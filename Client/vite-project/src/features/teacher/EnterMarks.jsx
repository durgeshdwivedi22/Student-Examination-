import { useEffect, useMemo, useRef, useState } from 'react';
import API from '../../shared/services/api';
import '../../features/school-admin/SchoolAdminPage.css';

const statusLabel = {
    P: 'Present',
    A: 'Absent',
    ML: 'Medical Leave'
};

function EnterMarks() {
    const [assignments, setAssignments] = useState([]);
    const [examId, setExamId] = useState('');
    const [classId, setClassId] = useState('');
    const [streamId, setStreamId] = useState('');
    const [assignmentId, setAssignmentId] = useState('');
    const [assignment, setAssignment] = useState(null);

    const [students, setStudents] = useState([]);
    const [values, setValues] = useState({});

    const [search, setSearch] = useState('');
    const [sort, setSort] = useState({
        key: '',
        direction: 'asc'
    });

    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [changedIds, setChangedIds] = useState([]);
    const [updatedIds, setUpdatedIds] = useState([]);
    const [actionFeedback, setActionFeedback] = useState('');

    // Lock and save states
    const [isLocked, setIsLocked] = useState(false);
    const [hasSavedMarks, setHasSavedMarks] = useState(false);

    const marksRefs = useRef({});

    // Load assigned examinations
    useEffect(() => {
        API.get('/student-marks/assigned-configurations')
            .then((response) => {
                setAssignments(response.data.assignments || []);
            })
            .catch((err) => {
                setError(
                    err.response?.data?.message ||
                    'Unable to load assignments.'
                );
            })
            .finally(() => setLoading(false));
    }, []);

    // Dropdown data
    const unique = (field, idField, filter) => [
        ...new Map(
            assignments
                .filter(filter)
                .map((item) => [
                    String(item[idField]),
                    {
                        id: item[idField],
                        name: item[field]
                    }
                ])
        ).values()
    ];

    const examinations = unique(
        'ExamName',
        'ExamId',
        () => true
    );

    const classes = unique(
        'ClassName',
        'ClassId',
        (item) => String(item.ExamId) === String(examId)
    );

    const streams = unique(
        'StreamName',
        'StreamId',
        (item) =>
            String(item.ExamId) === String(examId) &&
            String(item.ClassId) === String(classId)
    );

    const subjects = unique(
        'SubjectName',
        'AssignmentId',
        (item) =>
            String(item.ExamId) === String(examId) &&
            String(item.ClassId) === String(classId) &&
            (streamId
                ? String(item.StreamId) === String(streamId)
                : true)
    );

    // Clear student data
    const clearStudents = () => {
        setAssignment(null);
        setStudents([]);
        setValues({});
        setSearch('');

        setIsLocked(false);
        setHasSavedMarks(false);

        setChangedIds([]);
        setUpdatedIds([]);
        setActionFeedback('');
        setMessage('');
        setError('');
    };

    // Load students
    const showStudents = async (
        selectedAssignmentId = assignmentId,
        preserveMessage = false
    ) => {
        if (!selectedAssignmentId) {
            setError('Choose an assigned examination configuration.');
            return;
        }

        setError('');

        if (!preserveMessage) {
            setMessage('');
        }

        try {
            const response = await API.get(
                `/student-marks/assignment/${selectedAssignmentId}/students`
            );

            const loaded = response.data.students || [];

            setAssignment(response.data.assignment);
            setStudents(loaded);

            const mappedValues = Object.fromEntries(
                loaded.map((student) => [
                    student.StudentId,
                    {
                        status:
                            student.StudentStatus ||
                            (student.IsAbsent ? 'A' : 'P'),

                        marks:
                            student.ObtainedMarks == null
                                ? ''
                                : String(student.ObtainedMarks),

                        saved: Boolean(student.MarkId)
                    }
                ])
            );

            setValues(mappedValues);

            // Detect existing saved records
            const hasExistingRecords = loaded.some(
                (student) => Boolean(student.MarkId)
            );

            const allRecordsSaved =
                loaded.length > 0 &&
                loaded.every((student) => Boolean(student.MarkId));

            setHasSavedMarks(hasExistingRecords);

            // Lock automatically if all students have saved records
            setIsLocked(allRecordsSaved);

            setChangedIds([]);
            setUpdatedIds([]);

        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Unable to load students.'
            );
        }
    };

    // Update student values
    const setValue = (studentId, key, value) => {
        if (isLocked || saving) return;

        setValues((current) => ({
            ...current,
            [studentId]: {
                ...current[studentId],
                [key]: value
            }
        }));

        setChangedIds((current) =>
            current.includes(studentId)
                ? current
                : [...current, studentId]
        );

        setUpdatedIds([]);
        setActionFeedback('');
        setMessage('');
    };

    // Search and sorting
    const filtered = useMemo(() => {
        const query = search.trim().toLowerCase();

        let rows = query
            ? students.filter((student) =>
                [
                    student.AdmissionNumber,
                    student.RollNumber,
                    student.FullName,
                    student.FatherName
                ].some((value) =>
                    String(value || '')
                        .toLowerCase()
                        .includes(query)
                )
            )
            : [...students];

        if (sort.key) {
            rows.sort((a, b) => {
                const av = String(a[sort.key] || '')
                    .toLocaleLowerCase();

                const bv = String(b[sort.key] || '')
                    .toLocaleLowerCase();

                const result = av.localeCompare(
                    bv,
                    undefined,
                    {
                        numeric: true,
                        sensitivity: 'base'
                    }
                );

                return sort.direction === 'asc'
                    ? result
                    : -result;
            });
        }

        return rows;
    }, [students, search, sort]);

    const sortBy = (key) => {
        setSort((current) => ({
            key,
            direction:
                current.key === key && current.direction === 'asc'
                    ? 'desc'
                    : 'asc'
        }));
    };

    const sortIndicator = (key) =>
        sort.key !== key
            ? '↕'
            : sort.direction === 'asc'
                ? '▲'
                : '▼';

    // Validate marks
    const validate = () => {
        if (!assignment) return false;

        for (const student of students) {
            const entry = values[student.StudentId] || {
                status: 'P',
                marks: ''
            };

            if (entry.status === 'P') {
                const marks = Number(entry.marks);

                if (
                    entry.marks === '' ||
                    !Number.isFinite(marks) ||
                    marks < 0 ||
                    marks > Number(assignment.MaximumMarks)
                ) {
                    setError(
                        `Marks for ${student.FullName} must be between 0 and ${assignment.MaximumMarks}.`
                    );

                    marksRefs.current[student.StudentId]?.focus();

                    return false;
                }
            }
        }

        setError('');
        return true;
    };

    // Single save/update function
    const saveMarks = async () => {
        if (saving || isLocked) return;

        if (!assignmentId || !assignment || !validate()) {
            return;
        }

        setSaving(true);
        setError('');
        setMessage('');
        setActionFeedback(
            hasSavedMarks
                ? 'Updating marks...'
                : 'Saving marks...'
        );

        try {
            const affectedIds = [...changedIds];

            const entries = students.map((student) => ({
                studentId: student.StudentId,

                status:
                    values[student.StudentId]?.status || 'P',

                obtainedMarks:
                    (values[student.StudentId]?.status || 'P') === 'P'
                        ? values[student.StudentId]?.marks
                        : null
            }));

            // First save = POST
            // Subsequent saves = PUT
            const response = hasSavedMarks
                ? await API.put(
                    `/student-marks/assignment/${assignmentId}/bulk`,
                    { entries }
                )
                : await API.post(
                    `/student-marks/assignment/${assignmentId}/bulk`,
                    { entries }
                );

            setMessage(
                response.data.message || 'Marks saved successfully.'
            );

            setActionFeedback(
                hasSavedMarks
                    ? 'Marks updated successfully'
                    : 'Marks saved successfully'
            );

            setUpdatedIds(
                affectedIds.length
                    ? affectedIds
                    : students.map((student) => student.StudentId)
            );

            // Lock editing after successful save
            setIsLocked(true);
            setHasSavedMarks(true);

            // Reload saved records
            await showStudents(assignmentId, true);

            window.setTimeout(() => {
                setUpdatedIds([]);
                setActionFeedback('');
            }, 2500);

        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Unable to save marks.'
            );

            setActionFeedback('');

        } finally {
            setSaving(false);
        }
    };

    // Unlock marks for editing
    const enableEditing = () => {
        if (saving) return;

        setIsLocked(false);
        setChangedIds([]);
        setUpdatedIds([]);
        setMessage('');
        setActionFeedback('Editing enabled');
    };

    // Keyboard navigation
    const marksKeyDown = (event, index) => {
        if (
            event.key !== 'Enter' &&
            !(event.key === 'Tab' && !event.shiftKey)
        ) {
            return;
        }

        event.preventDefault();

        for (
            let next = index + 1;
            next < filtered.length;
            next += 1
        ) {
            const student = filtered[next];

            if (
                (values[student.StudentId]?.status || 'P') === 'P'
            ) {
                marksRefs.current[student.StudentId]?.focus();

                marksRefs.current[student.StudentId]?.select();

                return;
            }
        }
    };

    return (
        <div className="admin-page marks-page">

            {error && (
                <div className="admin-alert" role="alert">
                    {error}
                </div>
            )}

            {message && (
                <div className="admin-success" role="status">
                    {message}
                </div>
            )}

            {actionFeedback && (
                <div
                    className="marks-action-feedback"
                    role="status"
                >
                    {actionFeedback}
                </div>
            )}

            {loading ? (
                <p>Loading assigned examinations...</p>
            ) : (
                <>
                    {/* Examination Selection */}

                    <div className="marks-selection-grid">

                        <label>
                            Examination

                            <select
                                value={examId}
                                onChange={(event) => {
                                    setExamId(event.target.value);
                                    setClassId('');
                                    setStreamId('');
                                    setAssignmentId('');
                                    clearStudents();
                                }}
                            >
                                <option value="">
                                    Choose examination
                                </option>

                                {examinations.map((item) => (
                                    <option
                                        key={item.id}
                                        value={item.id}
                                    >
                                        {item.name}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <label>
                            Class

                            <select
                                value={classId}
                                disabled={!examId}
                                onChange={(event) => {
                                    setClassId(event.target.value);
                                    setStreamId('');
                                    setAssignmentId('');
                                    clearStudents();
                                }}
                            >
                                <option value="">
                                    Choose class
                                </option>

                                {classes.map((item) => (
                                    <option
                                        key={item.id}
                                        value={item.id}
                                    >
                                        {item.name}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <label>
                            Stream

                            <select
                                value={streamId}
                                disabled={!classId}
                                onChange={(event) => {
                                    setStreamId(event.target.value);
                                    setAssignmentId('');
                                    clearStudents();
                                }}
                            >
                                <option value="">
                                    Choose stream
                                </option>

                                {streams.map((item) => (
                                    <option
                                        key={item.id}
                                        value={item.id}
                                    >
                                        {item.name}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <label>
                            Subject

                            <select
                                value={assignmentId}
                                disabled={!streamId}
                                onChange={(event) => {
                                    const nextAssignmentId =
                                        event.target.value;

                                    setAssignmentId(nextAssignmentId);
                                    clearStudents();

                                    if (nextAssignmentId) {
                                        showStudents(nextAssignmentId);
                                    }
                                }}
                            >
                                <option value="">
                                    Choose subject
                                </option>

                                {subjects.map((item) => (
                                    <option
                                        key={item.id}
                                        value={item.id}
                                    >
                                        {item.name}
                                    </option>
                                ))}
                            </select>
                        </label>

                    </div>

                    {/* Student Marks Table */}

                    {assignment && (
                        <section className="admin-table-panel marks-table-panel marks-table-enter">

                            <div className="marks-table-heading">
                                <div>
                                    <strong>
                                        Maximum Marks: {assignment.MaximumMarks}
                                    </strong>
                                </div>
   <div className="marks-search-wrapper">

                                <input
                                    type="search"
                                    className="marks-search-input"
                                    aria-label="Search students"
                                    placeholder="Search admission, roll number or name"
                                    value={search}
                                    onChange={(event) =>
                                        setSearch(event.target.value)
                                    }
                                />

                                {search && (
                                    <button
                                        type="button"
                                        className="marks-search-clear"
                                        onClick={() => setSearch('')}
                                    >
                                        Clear
                                    </button>
                                )}

                            </div>
                              
                            </div>

                            {/* Search */}

                         

                            {/* Table */}

                            <div className="marks-table-responsive">

                                <table className="marks-table">

                                    <thead>
                                        <tr>

                                            <th>
                                                <button
                                                    type="button"
                                                    className="marks-sort-button"
                                                    onClick={() =>
                                                        sortBy('AdmissionNumber')
                                                    }
                                                >
                                                    Admission No.{' '}
                                                    {sortIndicator('AdmissionNumber')}
                                                </button>
                                            </th>

                                            <th>
                                                <button
                                                    type="button"
                                                    className="marks-sort-button"
                                                    onClick={() =>
                                                        sortBy('RollNumber')
                                                    }
                                                >
                                                    Roll No.{' '}
                                                    {sortIndicator('RollNumber')}
                                                </button>
                                            </th>

                                            <th>
                                                <button
                                                    type="button"
                                                    className="marks-sort-button"
                                                    onClick={() =>
                                                        sortBy('FullName')
                                                    }
                                                >
                                                    Student Name{' '}
                                                    {sortIndicator('FullName')}
                                                </button>
                                            </th>

                                            <th>Father's Name</th>

                                            <th>Attendance</th>

                                            <th>Marks</th>

                                        </tr>
                                    </thead>

                                    <tbody>

                                        {filtered.map((student, index) => {
                                            const entry =
                                                values[student.StudentId] || {
                                                    status: 'P',
                                                    marks: ''
                                                };

                                            const present =
                                                entry.status === 'P';

                                            return (
                                                <tr
                                                    key={student.StudentId}
                                                    className={`
                                                        ${changedIds.includes(student.StudentId)
                                                            ? 'marks-row-changed '
                                                            : ''}
                                                        ${updatedIds.includes(student.StudentId)
                                                            ? 'marks-row-updated'
                                                            : ''}
                                                    `}
                                                >

                                                    <td data-label="Admission No.">
                                                        {student.AdmissionNumber || '—'}
                                                    </td>

                                                    <td data-label="Roll No.">
                                                        {student.RollNumber || '—'}
                                                    </td>

                                                    <td data-label="Student Name">
                                                        {student.FullName}
                                                    </td>

                                                    <td data-label="Father's Name">
                                                        {student.FatherName || '—'}
                                                    </td>

                                                    <td data-label="Attendance">

                                                        <select
                                                            aria-label={`Attendance for ${student.FullName}`}
                                                            value={entry.status}
                                                            disabled={isLocked || saving}
                                                            onChange={(event) => {
                                                                const status =
                                                                    event.target.value;

                                                                setValue(
                                                                    student.StudentId,
                                                                    'status',
                                                                    status
                                                                );

                                                                if (status !== 'P') {
                                                                    setValue(
                                                                        student.StudentId,
                                                                        'marks',
                                                                        ''
                                                                    );
                                                                }
                                                            }}
                                                        >

                                                            {Object.entries(statusLabel).map(
                                                                ([value, label]) => (
                                                                    <option
                                                                        key={value}
                                                                        value={value}
                                                                    >
                                                                        {label}
                                                                    </option>
                                                                )
                                                            )}

                                                        </select>

                                                    </td>

                                                    <td data-label="Marks">

                                                        <input
                                                            ref={(node) =>
                                                                node
                                                                    ? marksRefs.current[student.StudentId] = node
                                                                    : delete marksRefs.current[student.StudentId]
                                                            }
                                                            type="number"
                                                            inputMode="decimal"
                                                            step="0.01"
                                                            min="0"
                                                            max={assignment.MaximumMarks}
                                                            disabled={
                                                                !present ||
                                                                isLocked ||
                                                                saving
                                                            }
                                                            value={entry.marks}
                                                            onChange={(event) =>
                                                                setValue(
                                                                    student.StudentId,
                                                                    'marks',
                                                                    event.target.value
                                                                )
                                                            }
                                                            onKeyDown={(event) =>
                                                                marksKeyDown(event, index)
                                                            }
                                                            aria-label={`Marks for ${student.FullName}`}
                                                        />

                                                    </td>

                                                </tr>
                                            );
                                        })}

                                        {filtered.length === 0 && (
                                            <tr>
                                                <td
                                                    colSpan="6"
                                                    style={{
                                                        textAlign: 'center',
                                                        padding: '25px'
                                                    }}
                                                >
                                                    No students found.
                                                </td>
                                            </tr>
                                        )}

                                    </tbody>

                                </table>

                            </div>

                            {/* Single Dynamic Button */}

                            <div className="marks-table-actions">

                                {isLocked ? (

                                    <button
                                        type="button"
                                        className="save-btn marks-action-button"
                                        disabled={saving}
                                        onClick={enableEditing}
                                    >
                                        UPDATE
                                    </button>

                                ) : (

                                    <button
                                        type="button"
                                        className="save-btn marks-action-button"
                                        disabled={saving || students.length === 0}
                                        onClick={saveMarks}
                                    >
                                        {saving
                                            ? 'SAVING...'
                                            : hasSavedMarks
                                                ? 'SAVE CHANGES'
                                                : 'SAVE'
                                        }
                                    </button>

                                )}

                            </div>

                        </section>
                    )}

                </>
            )}

        </div>
    );
}

export default EnterMarks;