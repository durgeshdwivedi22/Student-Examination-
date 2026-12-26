import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import PencilEditIcon from '../../shared/components/PencilEditIcon';
import API from '../../shared/services/api';
import './SchoolAdminPage.css';

const emptyForm = { fullName: '', fatherName: '', admissionNumber: '', rollNumber: '', classId: '', streamId: '' };

function Students() {
    const [students, setStudents] = useState([]);
    const [classes, setClasses] = useState([]);
    const [streams, setStreams] = useState([]);
    const [classStreams, setClassStreams] = useState([]);
    const [form, setForm] = useState(emptyForm);
    const [editingId, setEditingId] = useState(null);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    const load = async () => {
        try {
            const [studentResult, classResult, streamResult] = await Promise.all([
                API.get('/students'), API.get('/classes'), API.get('/streams')
            ]);
            setStudents(studentResult.data.students || []);
            setClasses(classResult.data.classes || []);
            setStreams(streamResult.data.streams || []);
            setClassStreams(streamResult.data.classStreams || classResult.data.classStreams || []);
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to load student data.');
        }
    };

    useEffect(() => { load(); }, []);

    const streamsForClass = streams.filter((stream) =>
        stream.IsActive && classStreams.some((mapping) =>
            String(mapping.ClassId) === String(form.classId) && Number(mapping.StreamId) === stream.StreamId
        )
    );

    const submit = async (event) => {
        event.preventDefault();
        setError('');
        setMessage('');
        try {
            const payload = {
                fullName: form.fullName.trim(),
                fatherName: form.fatherName.trim(),
                admissionNumber: form.admissionNumber.trim(),
                rollNumber: form.rollNumber.trim(),
                classId: Number(form.classId),
                streamId: Number(form.streamId)
            };
            if (!payload.fullName || !payload.fatherName || !payload.admissionNumber || !payload.rollNumber ||
                !payload.classId || !payload.streamId) {
                setError('Complete all student fields before saving.');
                return;
            }
            const response = editingId
                ? await API.put(`/students/${editingId}`, payload)
                : await API.post('/students/create', payload);
            setMessage(response.data.message);
            setForm(emptyForm);
            setEditingId(null);
            await load();
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to save student.');
        }
    };

    const editStudent = (student) => {
        setEditingId(student.StudentId);
        setForm({
            fullName: student.FullName || '',
            fatherName: student.FatherName || '',
            admissionNumber: student.AdmissionNumber || '',
            rollNumber: student.RollNumber || '',
            classId: String(student.ClassId || ''),
            streamId: String(student.StreamId || '')
        });
    };

    const deleteStudent = async (student) => {
        if (!window.confirm(`Permanently delete ${student.FullName}?`)) return;
        try {
            const response = await API.delete(`/students/${student.StudentId}`);
            setMessage(response.data.message);
            await load();
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to delete student.');
        }
    };

    return (
        <div className="admin-page">
            {/* <div className="admin-page-heading"><div><h1>Student</h1></div></div> */}
            {error && <div className="admin-alert" role="alert">{error}</div>}
            {message && <div className="admin-success" role="status">{message}</div>}
            <form className="admin-form" onSubmit={submit}>
                <input aria-label="Student name" placeholder="Student name" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} required />
                <input aria-label="Father's name" placeholder="Enter father's name." value={form.fatherName} onChange={(event) => setForm({ ...form, fatherName: event.target.value })} required />
                <input aria-label="Admission number" placeholder="Admission number" value={form.admissionNumber} onChange={(event) => setForm({ ...form, admissionNumber: event.target.value })} required />
                <input aria-label="Roll number" placeholder="Roll number" value={form.rollNumber} onChange={(event) => setForm({ ...form, rollNumber: event.target.value })} required />
                <select aria-label="Class" value={form.classId} onChange={(event) => setForm({ ...form, classId: event.target.value, streamId: '' })} required>
                    <option value="">Select class</option>
                    {classes.filter((item) => item.IsActive).map((item) => <option key={item.ClassId} value={item.ClassId}>{item.ClassName}</option>)}
                </select>
                <select aria-label="Stream" value={form.streamId} onChange={(event) => setForm({ ...form, streamId: event.target.value })} required>
                    <option value="">Select stream</option>
                    {streamsForClass.map((item) => <option key={item.StreamId} value={item.StreamId}>{item.StreamName}</option>)}
                </select>
                <button type="submit">{editingId ? 'Update Student' : 'Create Student'}</button>
                {editingId && <button type="button" className="restore-action" onClick={() => { setEditingId(null); setForm(emptyForm); }}>Cancel Edit</button>}
            </form>
            <div className="admin-table-panel">
                <table>
                    <thead><tr><th>S.No.</th><th>Student Name</th><th>Father's Name</th><th>Admission Number</th><th>Roll Number</th><th>Class</th><th>Stream</th><th>Action</th></tr></thead>
                    <tbody>
                        {students.map((student, index) => (
                            <tr key={student.StudentId}>
                                <td>{index + 1}</td><td>{student.FullName}</td><td>{student.FatherName || '—'}</td><td>{student.AdmissionNumber}</td><td>{student.RollNumber}</td>
                                <td>{student.ClassName}</td><td>{student.StreamName || '—'}</td>
                                <td>
                                    <div className="academic-row-actions">
                                    <button type="button" title="Edit student" aria-label={`Edit ${student.FullName}`} className="save-btn edit-action" onClick={() => editStudent(student)}><PencilEditIcon /></button>
                                    <button type="button" title="Delete student" aria-label={`Delete ${student.FullName}`} className="icon-action" onClick={() => deleteStudent(student)}><Trash2 size={15} /></button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

export default Students;
