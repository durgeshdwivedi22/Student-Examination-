import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import PencilEditIcon from '../../shared/components/PencilEditIcon';
import API from '../../shared/services/api';
import './SchoolAdminPage.css';

const emptyForm = { examName: '', classId: '', streamId: '', subjectId: '' };

function Examinations() {
    const [examinations, setExaminations] = useState([]);
    const [classes, setClasses] = useState([]);
    const [streams, setStreams] = useState([]);
    const [classStreams, setClassStreams] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [form, setForm] = useState(emptyForm);
    const [editingId, setEditingId] = useState(null);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    const load = async () => {
        try {
            const [examResult, classResult, streamResult, subjectResult] = await Promise.all([
                API.get('/examinations'), API.get('/classes'), API.get('/streams'), API.get('/subjects')
            ]);
            setExaminations(examResult.data.examinations || []);
            setClasses(classResult.data.classes || []);
            setStreams(streamResult.data.streams || []);
            setClassStreams(streamResult.data.classStreams || classResult.data.classStreams || []);
            setSubjects(subjectResult.data.subjects || []);
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to load examination data.');
        }
    };

    useEffect(() => { load(); }, []);

    const streamsForClass = streams.filter((stream) =>
        stream.IsActive && classStreams.some((mapping) =>
            String(mapping.ClassId) === String(form.classId) && Number(mapping.StreamId) === stream.StreamId
        )
    );
    const subjectsForStream = subjects.filter((subject) =>
        subject.IsActive &&
        String(subject.ClassId) === String(form.classId) &&
        Number(subject.StreamId) === Number(form.streamId)
    );

    const submit = async (event) => {
        event.preventDefault();
        setError('');
        setMessage('');
        try {
            const payload = {
                examName: form.examName.trim(),
                classId: Number(form.classId),
                streamId: Number(form.streamId),
                subjectId: Number(form.subjectId)
            };
            const response = editingId
                ? await API.put(`/examinations/${editingId}`, payload)
                : await API.post('/examinations/create', payload);
            setMessage(response.data.message);
            setForm(emptyForm);
            setEditingId(null);
            await load();
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to save examination.');
        }
    };

    const editExam = (item) => {
        setEditingId(item.ExamId);
        setForm({
            examName: item.ExamName || '',
            classId: String(item.ClassId || ''),
            streamId: String(item.StreamId || ''),
            subjectId: String(item.SubjectId || '')
        });
    };

    const deleteExam = async (item) => {
        if (!window.confirm(`Permanently delete ${item.ExamName}?`)) return;
        try {
            const response = await API.delete(`/examinations/${item.ExamId}`);
            setMessage(response.data.message);
            await load();
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to delete examination.');
        }
    };

    return (
        <div className="admin-page">
           
            {error && <div className="admin-alert" role="alert">{error}</div>}
            {message && <div className="admin-success" role="status">{message}</div>}
            <form className="admin-form" onSubmit={submit}>
                <input aria-label="Examination name" placeholder="Examination name" value={form.examName} onChange={(event) => setForm({ ...form, examName: event.target.value })} required />
                <select aria-label="Class" value={form.classId} onChange={(event) => setForm({ ...form, classId: event.target.value, streamId: '', subjectId: '' })} required>
                    <option value="">Select class</option>
                    {classes.filter((item) => item.IsActive).map((item) => <option key={item.ClassId} value={item.ClassId}>{item.ClassName}</option>)}
                </select>
                <select aria-label="Stream" value={form.streamId} onChange={(event) => setForm({ ...form, streamId: event.target.value, subjectId: '' })} required>
                    <option value="">Select stream</option>
                    {streamsForClass.map((item) => <option key={item.StreamId} value={item.StreamId}>{item.StreamName}</option>)}
                </select>
                <select aria-label="Subject" value={form.subjectId} onChange={(event) => setForm({ ...form, subjectId: event.target.value })} required>
                    <option value="">Select subject</option>
                    {subjectsForStream.map((item) => <option key={item.SubjectId} value={item.SubjectId}>{item.SubjectName}</option>)}
                </select>
                <button type="submit">{editingId ? 'Update Examination' : 'Create Examination'}</button>
                {editingId && <button type="button" className="restore-action" onClick={() => { setEditingId(null); setForm(emptyForm); }}>Cancel Edit</button>}
            </form>
            <div className="admin-table-panel">
                <table>
                    <thead><tr><th>S.No.</th><th>Examination Name</th><th>Class</th><th>Stream</th><th>Subject</th><th>Action</th></tr></thead>
                    <tbody>
                        {examinations.map((item, index) => (
                            <tr key={item.ExamId}>
                                <td>{index + 1}</td><td>{item.ExamName}</td><td>{item.ClassName || '—'}</td>
                                <td>{item.StreamName || '—'}</td><td>{item.SubjectName || '—'}</td>
                                <td>
                                    <div className="academic-row-actions">
                                    <button type="button" title="Edit examination" aria-label={`Edit ${item.ExamName}`} className="save-btn edit-action" onClick={() => editExam(item)}><PencilEditIcon /></button>
                                    <button type="button" title="Delete examination" aria-label={`Delete ${item.ExamName}`} className="icon-action" onClick={() => deleteExam(item)}><Trash2 size={15} /></button>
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

export default Examinations;
