const adminLoginForm = document.getElementById('adminLoginForm');
const adminDashboard = document.getElementById('adminDashboard');
const adminTable = document.getElementById('adminTable');
const adminSearchInput = document.getElementById('adminSearchInput');
const adminFilterStatus = document.getElementById('adminFilterStatus');
let allDocuments = [];
let filteredDocuments = [];
let currentSolvingId = null;

// Check if already logged in
document.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem('access_token');
    if (token) {
        // Verify token is valid by trying to fetch user data
        fetch('/auth/users/me', {
            headers: { 'Authorization': `Bearer ${token}` }
        })
        .then(response => {
            if (response.ok) {
                adminLoginForm.style.display = 'none';
                adminDashboard.style.display = 'block';
                loadAdminData();
            } else {
                localStorage.removeItem('access_token');
            }
        })
        .catch(() => localStorage.removeItem('access_token'));
    }
});

adminLoginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('adminUsername').value;
    const password = document.getElementById('adminPassword').value;

    try {
        const formData = new URLSearchParams();
        formData.append('username', username);
        formData.append('password', password);

        const response = await fetch('/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: formData
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Login failed');
        }

        const data = await response.json();
        localStorage.setItem('access_token', data.access_token);
        
        showToast('Admin login successful!', 'success');
        adminLoginForm.style.display = 'none';
        adminDashboard.style.display = 'block';
        loadAdminData();
    } catch (error) {
        showToast(error.message, 'error');
    }
});

async function loadAdminData() {
    try {
        const token = localStorage.getItem('access_token');
        const response = await fetch('/documents/', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('Failed to load documents');
        allDocuments = await response.json();
        filterAdminDocuments();
    } catch (error) {
        showToast(error.message, 'error');
    }
}

function filterAdminDocuments() {
    const searchQuery = adminSearchInput ? adminSearchInput.value.toLowerCase() : '';
    const statusFilter = adminFilterStatus ? adminFilterStatus.value : 'all';
    
    filteredDocuments = allDocuments.filter(doc => {
        const matchesSearch = !searchQuery ||
            (doc.title && doc.title.toLowerCase().includes(searchQuery)) ||
            (doc.filename && doc.filename.toLowerCase().includes(searchQuery)) ||
            (doc.case_number && doc.case_number.toLowerCase().includes(searchQuery));
            // Note: uploadedBy is not directly available in the response unless we join User table
            // For now, we skip searching by uploader
        
        let matchesStatus = true;
        if (statusFilter === 'open') {
            matchesStatus = doc.status === 'open';
        } else if (statusFilter === 'solved') {
            matchesStatus = doc.status === 'solved';
        }
        
        return matchesSearch && matchesStatus;
    });
    
    renderAdminTable(filteredDocuments);
}

function renderAdminTable(docs) {
    const tbody = adminTable.querySelector('tbody');
    tbody.innerHTML = '';

    if (docs.length === 0) {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td colspan="10" style="text-align: center; padding: 2rem; color: var(--muted-foreground);">
                No evidence files found
            </td>
        `;
        tbody.appendChild(row);
        return;
    }

    docs.forEach((doc) => {
        const row = document.createElement('tr');
        const formattedDate = new Date(doc.uploaded_at).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
        const formattedTime = new Date(doc.uploaded_at).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit'
        });

        const statusBadge = doc.status === 'solved'
            ? `<span style="background: #10b981; color: white; padding: 0.25rem 0.5rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600;">Solved</span>`
            : `<span style="background: #f59e0b; color: white; padding: 0.25rem 0.5rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600;">Open</span>`;

        row.innerHTML = `
            <td>User ${doc.uploaded_by_id}</td>
            <td>${doc.title || 'Untitled'}</td>
            <td>${doc.filename}</td>
            <td>${doc.case_number || 'N/A'}</td>
            <td>${statusBadge}</td>
            <td>${getFileTypeIcon(doc.file_type)}</td>
            <td>${(doc.file_size / 1024).toFixed(1)} KB</td>
            <td>${formattedDate}<br><small style="color: var(--muted-foreground);">${formattedTime}</small></td>
            <td><button onclick="previewDoc(${doc.id})" style="padding: 0.375rem 0.75rem; font-size: 0.8125rem;">Preview</button></td>
            <td>
                <div style="display: flex; gap: 0.25rem;">
                    ${doc.status !== 'solved' ? `<button onclick="openSolveModal(${doc.id})" style="background: #10b981; color: white; padding: 0.375rem 0.75rem; font-size: 0.8125rem; border: none; cursor: pointer; border-radius: var(--radius);">Solve ✓</button>` : ''}
                    <button onclick="deleteDoc(${doc.id})" style="background: var(--destructive); color: var(--destructive-foreground); padding: 0.375rem 0.75rem; font-size: 0.8125rem; border: none; cursor: pointer; border-radius: var(--radius);">Delete</button>
                </div>
            </td>
        `;
        tbody.appendChild(row);
    });
}

function getFileTypeIcon(type) {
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

async function previewDoc(id) {
    const doc = allDocuments.find(d => d.id === id);
    if (!doc) return;

    const modal = document.getElementById('previewModal');
    const title = document.getElementById('previewTitle');
    const content = document.getElementById('previewContent');
    const info = document.getElementById('previewInfo');

    title.textContent = doc.title || 'Untitled';
    info.innerHTML = `
        <strong>File:</strong> ${doc.filename}<br>
        <strong>Type:</strong> ${doc.file_type || 'Unknown'}<br>
        <strong>Size:</strong> ${(doc.file_size / 1024).toFixed(2)} KB<br>
        <strong>Uploaded by:</strong> User ${doc.uploaded_by_id}<br>
        <strong>Date:</strong> ${new Date(doc.uploaded_at).toLocaleString()}<br>
        <strong>Case Number:</strong> ${doc.case_number || 'N/A'}<br>
        <strong>Status:</strong> ${doc.status === 'solved' ? `Solved (${doc.case_solved_number})` : 'Open'}
    `;

    if (doc.file_type && doc.file_type.includes('image')) {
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
                <div style="font-size: 4rem; margin-bottom: 1rem;">${getFileTypeIcon(doc.file_type)}</div>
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

function openSolveModal(id) {
    currentSolvingId = id;
    const modal = document.getElementById('solveModal');
    const doc = allDocuments.find(d => d.id === id);
    const caseNumberInput = document.getElementById('solveCaseNumber');
    caseNumberInput.value = `SOLVED-${doc.case_number || 'CASE'}`;
    modal.style.display = 'flex';
}

function closeSolveModal() {
    const modal = document.getElementById('solveModal');
    modal.style.display = 'none';
    currentSolvingId = null;
    document.getElementById('solveCaseNumber').value = '';
}

async function markAsSolved() {
    const caseNumberInput = document.getElementById('solveCaseNumber');
    const caseSolvedNumber = caseNumberInput.value.trim();

    if (!caseSolvedNumber) {
        showToast('Please enter a case solved number!', 'error');
        return;
    }

    if (currentSolvingId !== null) {
        try {
            const token = localStorage.getItem('access_token');
            const response = await fetch(`/documents/${currentSolvingId}/status?status=solved&case_solved_number=${encodeURIComponent(caseSolvedNumber)}`, {
                method: 'PATCH',
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (!response.ok) throw new Error('Failed to update status');

            await loadAdminData();
            closeSolveModal();
            showToast('Case marked as solved successfully!', 'success');
        } catch (error) {
            showToast(error.message, 'error');
        }
    }
}

async function deleteDoc(id) {
    if (!confirm('Are you sure you want to delete this evidence file? This action cannot be undone.')) return;

    try {
        const token = localStorage.getItem('access_token');
        const response = await fetch(`/documents/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) throw new Error('Failed to delete document');

        await loadAdminData();
        showToast('Evidence file deleted successfully!', 'success');
    } catch (error) {
        showToast(error.message, 'error');
    }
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
        closePreviewModal();
        closeSolveModal();
    }
});

// Close solve modal on outside click
document.getElementById('solveModal').addEventListener('click', (e) => {
    if (e.target.id === 'solveModal') {
        closeSolveModal();
    }
});
