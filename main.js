const apiBase = 'https://localhost:7136';
const courseSelect = document.getElementById('courseSelect');
const uploadForm = document.getElementById('uploadForm');
const fileInput = document.getElementById('fileInput');
const fileList = document.getElementById('fileList');
const statusMsg = document.getElementById('statusMsg');

// Helper: get token
function getToken() {
    return document.getElementById('tokenInput').value.trim();
}

// Fetch and populate course list
async function loadCourses() {
    const token = getToken();
    if (!token) return;
    statusMsg.textContent = 'Loading courses...';
    try {
        const res = await fetch(apiBase + '/api/Course/List', {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Accept': 'text/plain'
            }
        });
        if (!res.ok) throw new Error('Failed to load courses');
        const text = await res.text();
        let courses;
        try {
            courses = JSON.parse(text);
        } catch (e) {
            throw new Error('Invalid course list response');
        }
        courseSelect.innerHTML = '<option value="">Select a course</option>';
        courses.forEach(c => {
            courseSelect.innerHTML += `<option value="${c.courseId}">${c.courseName} (${c.courseNo})</option>`;
        });
        statusMsg.textContent = '';
    } catch (err) {
        statusMsg.textContent = 'Error loading courses: ' + err.message;
    }
}


// Always load courses on page load
window.addEventListener('DOMContentLoaded', loadCourses);

uploadForm.addEventListener('submit', async function(e) {
    e.preventDefault();
    statusMsg.textContent = '';
    fileList.innerHTML = '';
    const token = getToken();
    const courseId = courseSelect.value;
    const files = fileInput.files;
    const description = document.getElementById('descriptionInput').value;
    const meta = {
        isSummaryMid: document.getElementById('isSummaryMid').checked,
        isSummaryFinal: document.getElementById('isSummaryFinal').checked,
        isPastExamMid: document.getElementById('isPastExamMid').checked,
        isPastExamFinal: document.getElementById('isPastExamFinal').checked,
        isBook: document.getElementById('isBook').checked,
        isPractical: document.getElementById('isPractical').checked,
        isOther: document.getElementById('isOther').checked
    };
    if (!token || !courseId || files.length === 0) {
        statusMsg.textContent = 'Please fill all required fields.';
        return;
    }
    // Find selected course object to get courseNo
    const selectedCourse = Array.from(courseSelect.options).find(opt => opt.value === courseId);
    let courseNo = '';
    if (selectedCourse) {
        // Extract courseNo from option text, e.g. "Course Name (4324)"
        const match = selectedCourse.text.match(/\((\d+)\)$/);
        if (match) courseNo = match[1];
    }
    for (const file of files) {
        try {
            // 1. Get upload URL (send courseNo as integer)

            const urlRes = await fetch(`${apiBase}/api/files/upload-url?courseNo=${encodeURIComponent(courseNo)}&fileName=${encodeURIComponent(file.name)}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!urlRes.ok) throw new Error('Failed to get upload URL');
            let uploadUrl;
            try {
                const urlJson = await urlRes.json();
                // Try common patterns: { url: { data: '...' } } or { data: '...' }
                if (urlJson.url && urlJson.url.data) {
                    uploadUrl = urlJson.url.data;
                } else if (urlJson.data) {
                    uploadUrl = urlJson.data;
                } else if (typeof urlJson === 'string') {
                    uploadUrl = urlJson;
                } else {
                    throw new Error('Invalid upload URL response');
                }
            } catch (err) {
                // fallback: try as text
                uploadUrl = await urlRes.text();
            }

            // 2. Upload file to URL (assuming PUT)
            const uploadRes = await fetch(uploadUrl, {
                method: 'PUT',
                headers: { 'x-ms-blob-type': 'BlockBlob' },
                body: file
            });
            if (!uploadRes.ok) throw new Error('File upload failed');

            // 3. Submit metadata
            const metaRes = await fetch(`${apiBase}/api/files`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    courseId,
                    creatorName: '', // Optionally prompt user
                    fileName: file.name,
                    description,
                    filePath: uploadUrl,
                    ...meta,
                    fileSize: file.size
                })
            });
            if (!metaRes.ok) throw new Error('Failed to submit file metadata');

            const li = document.createElement('li');
            li.textContent = `${file.name} uploaded successfully.`;
            fileList.appendChild(li);
        } catch (err) {
            const li = document.createElement('li');
            li.textContent = `${file.name} error: ${err.message}`;
            fileList.appendChild(li);
        }
    }
    statusMsg.textContent = 'Upload process finished.';
});
