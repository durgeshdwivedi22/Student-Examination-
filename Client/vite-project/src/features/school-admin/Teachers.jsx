import { useEffect, useState } from 'react';
import { Search, Trash2 } from 'lucide-react';

import PencilEditIcon from '../../shared/components/PencilEditIcon';
import API from '../../shared/services/api';

import './SchoolAdminPage.css';

const emptyAssignment = {
    examId: '',
    teacherId: '',
    classId: '',
    streamId: '',
    subjectId: ''
};

function Teachers() {
    const [examinations, setExaminations] = useState([]);
    const [teachers, setTeachers] = useState([]);
    const [classes, setClasses] = useState([]);
    const [streams, setStreams] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [assignments, setAssignments] = useState([]);

    const [form, setForm] = useState(emptyAssignment);

    const [editingId, setEditingId] = useState(null);

    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [search, setSearch] = useState('');

    // Load all required data
    const load = async () => {
        try {
            const [
                assignmentResult,
                examResult,
                teacherResult,
                classResult,
                streamResult,
                subjectResult
            ] = await Promise.all([
                API.get('/teacher-assignments'),
                API.get('/examinations'),
                API.get('/teachers'),
                API.get('/classes'),
                API.get('/streams'),
                API.get('/subjects')
            ]);

            setAssignments(
                assignmentResult.data.assignments || []
            );

            setExaminations(
                examResult.data.examinations || []
            );

            setTeachers(
                teacherResult.data.teachers || []
            );

            setClasses(
                classResult.data.classes || []
            );

            setStreams(
                streamResult.data.streams || []
            );

            setSubjects(
                subjectResult.data.subjects || []
            );

        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Unable to load teacher assignment data.'
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    // Reset form
    const resetForm = () => {
        setForm(emptyAssignment);
        setEditingId(null);
        setError('');
        setMessage('');
    };

    // Select examination and automatically fill related fields
    const handleExamChange = (event) => {
        const examId = event.target.value;

        const selected = examinations.find(
            (item) => String(item.ExamId) === String(examId)
        );

        setForm((current) => ({
            ...current,
            examId,
            classId: selected ? String(selected.ClassId || '') : '',
            streamId: selected ? String(selected.StreamId || '') : '',
            subjectId: selected ? String(selected.SubjectId || '') : ''
        }));
    };

    // Get selected class name
    const selectedClass = classes.find(
        (item) => String(item.ClassId) === String(form.classId)
    );

    // Get selected stream name
    const selectedStream = streams.find(
        (item) => String(item.StreamId) === String(form.streamId)
    );

    // Get selected subject name
    const selectedSubject = subjects.find(
        (item) => String(item.SubjectId) === String(form.subjectId)
    );

    // Create or update assignment
    const submit = async (event) => {
        event.preventDefault();

        setError('');
        setMessage('');

        if (
            !form.examId ||
            !form.classId ||
            !form.streamId ||
            !form.subjectId ||
            !form.teacherId
        ) {
            setError('Please select all required fields.');
            return;
        }

        if (saving) return;

        setSaving(true);

        try {
            const payload = {
                examId: Number(form.examId),
                teacherId: Number(form.teacherId)
            };

            let response;

            if (editingId) {
                response = await API.put(
                    `/teacher-assignments/${editingId}`,
                    payload
                );
            } else {
                response = await API.post(
                    '/teacher-assignments/create',
                    payload
                );
            }

            setMessage(
                response.data.message ||
                'Teacher assignment saved successfully.'
            );

            setForm(emptyAssignment);
            setEditingId(null);

            await load();

        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Unable to save teacher assignment.'
            );
        } finally {
            setSaving(false);
        }
    };

    // Edit assignment
    const editAssignment = (item) => {
        setError('');
        setMessage('');

        setEditingId(item.AssignmentId);

        setForm({
            examId: String(item.ExamId || ''),
            teacherId: String(item.TeacherId || ''),
            classId: String(item.ClassId || ''),
            streamId: String(item.StreamId || ''),
            subjectId: String(item.SubjectId || '')
        });

        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    };

    // Delete assignment
    const deleteAssignment = async (item) => {
        const confirmed = window.confirm(
            `Permanently delete this assignment for ${item.TeacherName}?`
        );

        if (!confirmed) return;

        setError('');
        setMessage('');

        try {
            const response = await API.delete(
                `/teacher-assignments/${item.AssignmentId}`
            );

            setMessage(
                response.data.message ||
                'Assignment deleted successfully.'
            );

            if (editingId === item.AssignmentId) {
                resetForm();
            }

            await load();

        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Unable to delete assignment.'
            );
        }
    };

    const visibleAssignments = assignments.filter((item) =>
        [item.ExamName, item.ClassName, item.StreamName, item.SubjectName, item.TeacherName]
            .some((value) => String(value || '').toLowerCase().includes(search.toLowerCase()))
    );

    return (
        <div className="admin-page">
          
       

            {/* Assignment Form */}

            <form
                className="admin-form"
                onSubmit={submit}
            >

                {/* 1. Examination */}

                <select
                    aria-label="Examination"
                    value={form.examId}
                    onChange={handleExamChange}
                    required
                >
                    <option value="">
                        Select Examination
                    </option>

                    {examinations
                        .filter((item) =>
                            item.IsActive ||
                            String(item.ExamId) === String(form.examId)
                        )
                        .map((item) => (
                            <option
                                key={item.ExamId}
                                value={item.ExamId}
                            >
                                {item.ExamName}
                            </option>
                        ))
                    }
                </select>

                {/* 2. Class */}

                <select
                    aria-label="Class"
                    value={form.classId}
                    disabled={!form.examId}
                >
                    <option value="">
                        Select Class
                    </option>

                    {form.classId && (
                        <option value={form.classId}>
                            {selectedClass?.ClassName ||
                                examinations.find(
                                    (item) =>
                                        String(item.ExamId) ===
                                        String(form.examId)
                                )?.ClassName ||
                                'Selected Class'}
                        </option>
                    )}
                </select>

                {/* 3. Stream */}

                <select
                    aria-label="Stream"
                    value={form.streamId}
                    disabled={!form.examId}
                >
                    <option value="">
                        Select Stream
                    </option>

                    {form.streamId && (
                        <option value={form.streamId}>
                            {selectedStream?.StreamName ||
                                examinations.find(
                                    (item) =>
                                        String(item.ExamId) ===
                                        String(form.examId)
                                )?.StreamName ||
                                'Selected Stream'}
                        </option>
                    )}
                </select>

                {/* 4. Subject */}

                <select
                    aria-label="Subject"
                    value={form.subjectId}
                    disabled={!form.examId}
                >
                    <option value="">
                        Select Subject
                    </option>

                    {form.subjectId && (
                        <option value={form.subjectId}>
                            {selectedSubject?.SubjectName ||
                                examinations.find(
                                    (item) =>
                                        String(item.ExamId) ===
                                        String(form.examId)
                                )?.SubjectName ||
                                'Selected Subject'}
                        </option>
                    )}
                </select>

                {/* 5. Teacher */}

                <select
                    aria-label="Teacher"
                    value={form.teacherId}
                    onChange={(event) =>
                        setForm((current) => ({
                            ...current,
                            teacherId: event.target.value
                        }))
                    }
                    required
                >
                    <option value="">
                        Select Teacher
                    </option>

                    {teachers
                        .filter((item) =>
                            item.IsActive ||
                            String(item.UserId) === String(form.teacherId)
                        )
                        .map((item) => (
                            <option
                                key={item.UserId}
                                value={item.UserId}
                            >
                                {item.FullName}
                            </option>
                        ))
                    }
                </select>

                {/* Submit */}

                <button
                    type="submit"
                    disabled={saving}
                >
                    {saving
                        ? 'PLEASE WAIT...'
                        : editingId
                            ? 'UPDATE ASSIGNMENT'
                            : 'CREATE ASSIGNMENT'
                    }
                </button>

                {editingId && (
                    <button
                        type="button"
                        className="restore-action"
                        onClick={resetForm}
                    >
                        CANCEL EDIT
                    </button>
                )}

            </form>

            {/* Assignment Table */}

            <div className="admin-table-panel">

                <div className="assignment-table-filters">
                    <h3>Teacher Assignments</h3>
                    <label className="erp-table-search">
                        <Search size={15} aria-hidden="true" />
                        <input
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search assignments"
                        />
                    </label>
                </div>

                {loading ? (
                    <p>Loading teacher assignments...</p>
                ) : (

                    <div className="admin-table-responsive">

                        <table>

                            <thead>
                                <tr>
                                    <th>S.No.</th>
                                    <th>Examination</th>
                                    <th>Class</th>
                                    <th>Stream</th>
                                    <th>Subject</th>
                                    <th>Teacher</th>
                                    <th>Action</th>
                                </tr>
                            </thead>

                            <tbody>

                                {visibleAssignments.length > 0 ? (

                                    visibleAssignments.map((item, index) => (

                                        <tr key={item.AssignmentId}>

                                            <td>{index + 1}</td>

                                            <td>
                                                {item.ExamName || '—'}
                                            </td>

                                            <td>
                                                {item.ClassName || '—'}
                                            </td>

                                            <td>
                                                {item.StreamName || '—'}
                                            </td>

                                            <td>
                                                {item.SubjectName || '—'}
                                            </td>

                                            <td>
                                                {item.TeacherName || '—'}
                                            </td>

                                            <td>
                                                <div className="academic-row-actions">

                                                    <button
                                                        type="button"
                                                        title="Edit assignment"
                                                        aria-label="Edit assignment"
                                                        className="save-btn edit-action"
                                                        onClick={() =>
                                                            editAssignment(item)
                                                        }
                                                    >
                                                        <PencilEditIcon />
                                                    </button>

                                                    <button
                                                        type="button"
                                                        title="Delete assignment"
                                                        aria-label="Delete assignment"
                                                        className="icon-action"
                                                        onClick={() =>
                                                            deleteAssignment(item)
                                                        }
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>

                                                </div>
                                            </td>

                                        </tr>

                                    ))

                                ) : (

                                    <tr>
                                        <td
                                            colSpan="7"
                                            style={{
                                                textAlign: 'center',
                                                padding: '25px'
                                            }}
                                        >
                                            No teacher assignments found.
                                        </td>
                                    </tr>

                                )}

                            </tbody>

                        </table>

                    </div>
                )}

            </div>

        </div>
    );
}

export default Teachers;