import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import PencilEditIcon from '../../shared/components/PencilEditIcon';
import API from '../../shared/services/api';
import './SchoolAdminPage.css';

const emptyForm = { fullName: '', email: '', password: '' };

function TeacherAccounts() {
    const [teachers, setTeachers] = useState([]);
    const [form, setForm] = useState(emptyForm);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [workingTeacherId, setWorkingTeacherId] = useState(null);
    const [editingId, setEditingId] = useState(null);

    const loadTeachers = async () => {
        try {
            const response = await API.get('/teachers');
            setTeachers(response.data.teachers || []);
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to load teachers.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        let cancelled = false;
        API.get('/teachers')
            .then((response) => {
                if (!cancelled) setTeachers(response.data.teachers || []);
            })
            .catch((err) => {
                if (!cancelled) setError(err.response?.data?.message || 'Unable to load teachers.');
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => { cancelled = true; };
    }, []);

    const createTeacher = async (event) => {
        event.preventDefault();
        setError('');
        setMessage('');
        setSaving(true);
        try {
            const response = editingId
                ? await API.put(`/teachers/${editingId}`, form)
                : await API.post('/teachers/create', form);
            setMessage(response.data.message || (editingId ? 'Teacher updated.' : 'Teacher account created.'));
            setForm(emptyForm);
            setEditingId(null);
            await loadTeachers();
        } catch (err) {
            setError(err.response?.data?.message || (editingId ? 'Unable to update teacher.' : 'Unable to create teacher.'));
        } finally {
            setSaving(false);
        }
    };

    const editTeacher = (teacher) => {
        setEditingId(teacher.UserId);
        setForm({ fullName: teacher.FullName || '', email: teacher.Email || '', password: '' });
        setError('');
        setMessage('');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const cancelEdit = () => {
        setEditingId(null);
        setForm(emptyForm);
    };

    const deleteTeacher = async (teacher) => {
        if (!window.confirm(`Permanently delete ${teacher.FullName}? This cannot be undone.`)) return;
        setWorkingTeacherId(teacher.UserId);
        setError('');
        setMessage('');
        try {
            const response = await API.delete(`/teachers/${teacher.UserId}`);
            setMessage(response.data.message);
            await loadTeachers();
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to delete teacher.');
        } finally {
            setWorkingTeacherId(null);
        }
    };

    const visibleTeachers = teachers.filter((teacher) =>
        Boolean(teacher.IsActive)
    );

    return (
        <section className="teacher-work-panel" role="tabpanel">
           
            {error && <div className="admin-alert" role="alert">{error}</div>}
            {message && <div className="admin-success" role="status">{message}</div>}
            <form className="admin-form teacher-form" onSubmit={createTeacher}>
                <h3>{editingId ? 'Edit teacher account' : ''}</h3>
                <label>
                    <input autoComplete="name" placeholder="Example: Asha Sharma" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} required />
                </label>
                <label>
                    <input type="email" autoComplete="email" placeholder="teacher@example.com" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
                </label>
                <label>
                    <input type="password" autoComplete="new-password" minLength="6" placeholder={editingId ? 'Leave blank to keep current password' : 'At least 6 characters'} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required={!editingId} />
                </label>
              
                <button type="submit" disabled={saving}>{saving ? 'Saving...' : (editingId ? 'Update teacher account' : 'Create teacher account')}</button>
                {editingId && <button type="button" className="restore-action" onClick={cancelEdit}>Cancel edit</button>}
            </form>
            <div className="admin-table-panel">
              
                {loading ? <p>Loading teachers...</p> : (
                    <table>
                        <thead><tr>  <th>Name</th>  <th>Email</th><th>Status</th><th>Action</th></tr></thead>
                        <tbody>{visibleTeachers.map((teacher) => (
                            <tr key={teacher.UserId}>
                                <td>{teacher.FullName}</td>
                                <td>{teacher.Email}</td>
                                <td>{teacher.IsActive ? 'Active' : 'Removed'}</td>
                                <td>
                                    <div className="academic-row-actions">
                                    <button type="button" title="Edit teacher" aria-label={`Edit ${teacher.FullName}`} className="save-btn edit-action" onClick={() => editTeacher(teacher)} disabled={workingTeacherId === teacher.UserId}>
                                        <PencilEditIcon />
                                    </button>
                                    <button type="button" title="Delete teacher" aria-label={`Delete ${teacher.FullName}`} className="icon-action" disabled={workingTeacherId === teacher.UserId} onClick={() => deleteTeacher(teacher)}>
                                        <Trash2 size={15} />
                                    </button>
                                    </div>
                                </td>
                            </tr>
                        ))}</tbody>
                    </table>
                )}
                {!loading && visibleTeachers.length === 0 && <p>No active teachers yet.</p>}
            </div>
        </section>
    );
}

export default TeacherAccounts;
