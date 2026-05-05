const userDisplay = document.getElementById('userDisplay');
const documentForm = document.getElementById('documentForm');
const documentsGrid = document.getElementById('documentsGrid');
const totalDocs = document.getElementById('totalDocs');
const todayUploads = document.getElementById('todayUploads');
const solvedCases = document.getElementById('solvedCases');
let documents = [];
let filteredDocuments = [];
let currentUser = null;

document.addEventListener('DOMContentLoaded', async () => {
    const token = localStorage.getItem('access_token');
    if (!token) {
        window.location.href = '/static/index.html';
        return;
    }

    try {
        const response = await fetch('/auth/users/me', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('Unauthorized');
        currentUser = await response.json();
        userDisplay.textContent = currentUser.username;
    } catch (error) {
        localStorage.removeItem('access_token');
        window.location.href = '/static/index.html';
        return;
    }
    
    initChart();
    await loadDocuments();
    initDarkMode();
});

documentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('docTitle').value;
    const caseNumber = document.getElementById('caseNumber').value;
    const fileInput = document.getElementById('docFile');
    const file = fileInput.files[0];

    if (!file) {
        showToast('Please select a file', 'error');
        return;
    }

    const formData = new FormData();
    formData.append('title', title);
    if (caseNumber) formData.append('caseNumber', caseNumber);
    formData.append('file', file);

    try {
        const token = localStorage.getItem('access_token');
        const response = await fetch('/documents/upload', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`
            },
            body: formData
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Upload failed');
        }

        const newDoc = await response.json();
        documents.push(newDoc);
        updateDocuments();
        searchDocuments(document.getElementById('searchInput').value);
        sortDocuments(document.getElementById('sortSelect').value);
        documentForm.reset();
        showToast('Evidence uploaded successfully!', 'success');
    } catch (error) {
        showToast(error.message, 'error');
    }
});

async function loadDocuments() {
    try {
        const token = localStorage.getItem('access_token');
        const response = await fetch('/documents/', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('Failed to load documents');
        documents = await response.json();
        updateDocuments();
    } catch (error) {
        showToast(error.message, 'error');
    }
}

function updateDocuments() {
    filteredDocuments = [...documents];
    updateDocumentsDisplay(filteredDocuments);
    
    totalDocs.textContent = documents.length;
    
    const today = new Date().toDateString();
    const todayCount = documents.filter(doc => new Date(doc.uploaded_at).toDateString() === today).length;
    todayUploads.textContent = todayCount;
    
    const solvedCount = documents.filter(doc => doc.status === 'solved').length;
    solvedCases.textContent = solvedCount;
}

// Note: Editing is not implemented in the backend API for this version
// This function will only update the client-side view temporarily
function editDoc(index) {
    const doc = filteredDocuments[index];
    const newTitle = prompt('Edit Evidence Title:', doc.title);
    if (newTitle !== null) {
        // In a real app, this would send a PATCH request
        // For now, we just update the local array for display
        const originalIndex = documents.findIndex(d => d.id === doc.id);
        if (originalIndex !== -1) {
            documents[originalIndex].title = newTitle;
            updateDocuments();
            searchDocuments(document.getElementById('searchInput').value);
            sortDocuments(document.getElementById('sortSelect').value);
            showToast('Title updated (local only)', 'success');
        }
    }
}

async function previewDoc(index) {
    const doc = filteredDocuments[index];
    const modal = document.getElementById('previewModal');
    const title = document.getElementById('previewTitle');
    const content = document.getElementById('previewContent');
    const info = document.getElementById('previewInfo');

    title.textContent = doc.title || 'Untitled';
    info.innerHTML = `
        <strong>File:</strong> ${doc.filename}<br>
        <strong>Type:</strong> ${doc.file_type || 'Unknown'}<br>
        <strong>Size:</strong> ${(doc.file_size / 1024).toFixed(2)} KB<br>
        <strong>Uploaded:</strong> ${new Date(doc.uploaded_at).toLocaleString()}
    `;

    if (doc.file_type && doc.file_type.includes('image')) {
        // Fetch image blob
        try {
            const token = localStorage.getItem('access_token');
            const response = await fetch(`/documents/${doc.id}/file`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.ok) {
                const blob = await response.blob();
                const url = URL.createObjectURL(blob);
                content.innerHTML = `<img src="${url}" alt="${doc.filename}" style="max-width: 100%; max-height: 60vh; border-radius: var(--radius); border: 1px solid var(--border);">`;
            } else {
                throw new Error('Failed to load image');
            }
        } catch (e) {
            content.innerHTML = `<p style="color: var(--destructive);">Could not load image preview</p>`;
        }
    } else {
        content.innerHTML = `
            <div style="text-align: center; padding: 2rem;">
                <div style="font-size: 4rem; margin-bottom: 1rem;">${getFileIcon(doc.file_type)}</div>
                <p style="color: var(--muted-foreground);">Preview not available for this file type</p>
                <a href="/documents/${doc.id}/file" target="_blank" style="display: inline-block; margin-top: 1rem; padding: 0.5rem 1rem; background: var(--primary); color: var(--primary-foreground); text-decoration: none; border-radius: var(--radius);">Download File</a>
            </div>
        `;
    }

    modal.style.display = 'flex';
}

function closePreviewModal() {
    const modal = document.getElementById('previewModal');
    modal.style.display = 'none';
}

async function deleteDoc(index) {
    if (!confirm('Are you sure you want to delete this evidence file? This action cannot be undone.')) return;

    const doc = filteredDocuments[index];
    try {
        const token = localStorage.getItem('access_token');
        const response = await fetch(`/documents/${doc.id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) throw new Error('Failed to delete document');

        documents = documents.filter(d => d.id !== doc.id);
        updateDocuments();
        searchDocuments(document.getElementById('searchInput').value);
        sortDocuments(document.getElementById('sortSelect').value);
        showToast('Evidence file deleted successfully!', 'success');
    } catch (error) {
        showToast(error.message, 'error');
    }
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

function getFileIcon(type) {
    if (!type) return '📄';
    if (type.includes('image')) return '🖼️';
    if (type.includes('video')) return '🎥';
    if (type.includes('audio')) return '🎵';
    if (type.includes('pdf')) return '📕';
    if (type.includes('word') || type.includes('document')) return '📘';
    if (type.includes('spreadsheet') || type.includes('excel')) return '📗';
    if (type.includes('presentation') || type.includes('powerpoint')) return '📙';
    if (type.includes('zip') || type.includes('archive')) return '📦';
    if (type.includes('text')) return '📝';
    return '📄';
}

function initChart() {
    const ctx = document.getElementById('accuracyChart').getContext('2d');
    // Note: Chart data is hardcoded for now, ideally fetch stats from API
    new Chart(ctx, {
        type: 'line',
        data: {
            labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
            datasets: [{
                label: 'Evidence Uploads',
                data: [5, 8, 12, 7, 15, 10, 9],
                borderColor: '#18181b',
                backgroundColor: 'rgba(24, 24, 27, 0.1)',
                fill: true,
                tension: 0.4,
                pointBackgroundColor: '#18181b',
                pointBorderColor: '#fff',
                pointBorderWidth: 2,
                pointRadius: 5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        font: {
                            size: 14,
                            weight: '600'
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    }
                },
                x: {
                    grid: {
                        display: false
                    }
                }
            }
        }
    });
}

function initDarkMode() {
    const savedMode = localStorage.getItem('darkMode');
    if (savedMode === 'true') {
        document.documentElement.setAttribute('data-theme', 'dark');
    }
}

function toggleDarkMode() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (isDark) {
        document.documentElement.removeAttribute('data-theme');
        localStorage.setItem('darkMode', 'false');
    } else {
        document.documentElement.setAttribute('data-theme', 'dark');
        localStorage.setItem('darkMode', 'true');
    }
}

function logout() {
    localStorage.removeItem('access_token');
    window.location.href = '/static/index.html';
}

function searchDocuments(query) {
    const lowerQuery = query.toLowerCase();
    filteredDocuments = documents.filter(doc => 
        (doc.title && doc.title.toLowerCase().includes(lowerQuery)) ||
        (doc.filename && doc.filename.toLowerCase().includes(lowerQuery)) ||
        (doc.case_number && doc.case_number.toLowerCase().includes(lowerQuery))
    );
    updateDocumentsDisplay(filteredDocuments);
}

function updateDocumentsDisplay(docs) {
    documentsGrid.innerHTML = '';
    
    if (docs.length === 0) {
        documentsGrid.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 3rem; color: var(--muted-foreground);">
                <div style="font-size: 3rem; margin-bottom: 1rem;">📁</div>
                <p>No evidence files found</p>
            </div>
        `;
        return;
    }
    
    docs.forEach((doc, index) => {
        const card = document.createElement('div');
        card.className = 'document-card';
        const icon = getFileIcon(doc.file_type);
        const formattedDate = new Date(doc.uploaded_at).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
        const formattedTime = new Date(doc.uploaded_at).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit'
        });

        const solvedBadge = doc.status === 'solved' && doc.case_solved_number
            ? `<div style="background: #10b981; color: white; padding: 0.375rem 0.75rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; display: inline-block; margin-bottom: 0.5rem;">✓ Case Solved ${doc.case_solved_number}</div>`
            : '';

        card.innerHTML = `
            <div style="font-size: 2.5rem; margin-bottom: 0.75rem;">${icon}</div>
            ${solvedBadge}
            <h4>${doc.title || 'Untitled'}</h4>
            <p style="font-size: 0.8125rem;">${doc.filename}</p>
            <p style="font-size: 0.75rem; color: var(--muted-foreground); margin: 0.5rem 0 1rem 0;">
                <span style="display: inline-block; margin-right: 0.5rem;">📅 ${formattedDate}</span>
                <span style="display: inline-block; margin-right: 0.5rem;">🕐 ${formattedTime}</span>
                <span style="display: inline-block;">📦 ${(doc.file_size / 1024).toFixed(1)} KB</span>
            </p>
            ${doc.case_number ? `<p style="font-size: 0.75rem; color: var(--muted-foreground); margin: 0.25rem 0 1rem 0;">🕵️ Case: ${doc.case_number}</p>` : ''}
            <div style="display: flex; gap: 0.25rem; justify-content: center; flex-wrap: wrap;">
                <button onclick="editDoc(${index})" style="padding: 0.375rem 0.75rem; font-size: 0.8125rem;">Edit</button>
                <button onclick="previewDoc(${index})" style="padding: 0.375rem 0.75rem; font-size: 0.8125rem;">Preview</button>
                <button onclick="deleteDoc(${index})" style="background: var(--destructive); color: var(--destructive-foreground); padding: 0.375rem 0.75rem; font-size: 0.8125rem;">Delete</button>
            </div>
        `;
        documentsGrid.appendChild(card);
    });
}

function sortDocuments(sortBy) {
    const docs = [...filteredDocuments];
    
    switch(sortBy) {
        case 'newest':
            docs.sort((a, b) => new Date(b.uploaded_at) - new Date(a.uploaded_at));
            break;
        case 'oldest':
            docs.sort((a, b) => new Date(a.uploaded_at) - new Date(b.uploaded_at));
            break;
        case 'name':
            docs.sort((a, b) => (a.filename || '').localeCompare(b.filename || ''));
            break;
        case 'name-desc':
            docs.sort((a, b) => (b.filename || '').localeCompare(a.filename || ''));
            break;
        case 'size':
            docs.sort((a, b) => a.file_size - b.file_size);
            break;
        case 'size-desc':
            docs.sort((a, b) => b.file_size - a.file_size);
            break;
    }
    
    updateDocumentsDisplay(docs);
}

function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);
    
    setTimeout(() => {
        toast.style.animation = 'slideOut 0.3s ease forwards';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// Close modal on outside click
document.getElementById('previewModal').addEventListener('click', (e) => {
    if (e.target.id === 'previewModal') {
        closePreviewModal();
    }
});

// Close modal on Escape key
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const modal = document.getElementById('previewModal');
        if (modal && modal.style.display === 'flex') {
            closePreviewModal();
        }
    }
});
