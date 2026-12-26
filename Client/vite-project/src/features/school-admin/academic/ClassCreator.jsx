import { useEffect, useMemo, useState } from 'react';
import {
    Trash2,
    Plus,
    Save,
    Search,
    X
} from 'lucide-react';

import API from '../../../shared/services/api';
import PencilEditIcon from '../../../shared/components/PencilEditIcon';
import './ClassCreator.css';

function ClassCreator() {
    const [classes, setClasses] = useState([]);
    const [streams, setStreams] = useState([]);
    const [subjects, setSubjects] = useState([]);

    const [className, setClassName] = useState('');
    const [selectedStreams, setSelectedStreams] = useState([]);
    const [newStreamName, setNewStreamName] = useState('');

    const [selectedSubjects, setSelectedSubjects] = useState([]);
    const [newSubjectName, setNewSubjectName] = useState('');

    const [editingClassId, setEditingClassId] = useState(null);

    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [classSearch, setClassSearch] = useState('');
    const [streamManagerOpen, setStreamManagerOpen] = useState(false);
    const [editingStreamId, setEditingStreamId] = useState(null);
    const [streamEditName, setStreamEditName] = useState('');

    // LOAD DATA
    const load = async () => {
        setLoading(true);
        try {
            const [classResult, streamResult, subjectResult] =
                await Promise.all([
                    API.get('/classes'),
                    API.get('/streams'),
                    API.get('/subjects')
                ]);

            const classMappings =
                classResult.data.classStreams ||
                streamResult.data.classStreams ||
                [];

            const classList = classResult.data.classes || [];

            setClasses(
                classList.map(item => ({
                    ...item,
                    classStreams: classMappings.filter(
                        mapping =>
                            Number(mapping.ClassId) === Number(item.ClassId)
                    )
                }))
            );

            setStreams(streamResult.data.streams || []);
            setSubjects(subjectResult.data.subjects || []);

            setError('');
        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Unable to load class information.'
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    // RESET FORM
    const reset = () => {
        setClassName('');
        setSelectedStreams([]);
        setNewStreamName('');
        setSelectedSubjects([]);
        setNewSubjectName('');
        setEditingClassId(null);
        setStreamManagerOpen(false);
        setEditingStreamId(null);
        setStreamEditName('');
        setClassSearch('');
        setError('');
        setMessage('');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    // SUBJECT KEY
    const subjectKey = (subjectName, streamId) =>
        `${subjectName.trim().toLowerCase()}_${streamId}`;

    // UNIQUE SUBJECT LIST
    const subjectCatalog = useMemo(() => {
        const uniqueSubjects = new Map();

        subjects
            .filter(subject => subject.IsActive !== false)
            .forEach(subject => {
                const name = subject.SubjectName?.trim();

                if (!name) return;

                const key = name.toLowerCase();

                if (!uniqueSubjects.has(key)) {
                    uniqueSubjects.set(key, subject);
                }
            });

        return [...uniqueSubjects.values()];
    }, [subjects]);

    const createStream = async () => {
        const name = newStreamName.trim();
        if (!name) {
            setError('Enter a stream name.');
            return;
        }
        setError('');
        setMessage('');
        try {
            const response = await API.post('/streams/create', { streamName: name });
            const stream = response.data.stream;
            setNewStreamName('');
            setSelectedStreams(current =>
                stream?.StreamId
                    ? [...new Set([...current, String(stream.StreamId)])]
                    : current
            );
            setMessage('Stream created successfully.');
            await load();
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to create stream.');
        }
    };

    const startStreamEdit = (stream) => {
        setEditingStreamId(stream.StreamId);
        setStreamEditName(stream.StreamName);
    };

    const updateStream = async (streamId) => {
        const name = streamEditName.trim();
        if (!name) {
            setError('Enter a stream name.');
            return;
        }
        try {
            await API.put(`/streams/${streamId}`, { streamName: name });
            setEditingStreamId(null);
            setStreamEditName('');
            setMessage('Stream updated successfully.');
            await load();
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to update stream.');
        }
    };

    const deactivateStream = async (stream) => {
        if (!window.confirm(`Remove ${stream.StreamName}? Existing class records will be preserved.`)) return;
        try {
            await API.patch(`/streams/${stream.StreamId}/deactivate`);
            setSelectedStreams(current =>
                current.filter(id => id !== String(stream.StreamId))
            );
            setSelectedSubjects(current =>
                current.filter(item => item.streamId !== String(stream.StreamId))
            );
            setMessage('Stream removed successfully.');
            await load();
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to remove stream.');
        }
    };

    // STREAM SELECTION
    const toggleStream = streamId => {
        const id = String(streamId);

        setSelectedStreams(current =>
            current.includes(id)
                ? current.filter(item => item !== id)
                : [...current, id]
        );

        setSelectedSubjects(current =>
            current.filter(item => item.streamId !== id)
        );
    };

    // SUBJECT SELECTION
    const toggleSubject = (subject, streamId) => {
        const key = subjectKey(subject.SubjectName, streamId);

        setSelectedSubjects(current => {
            const exists = current.some(item => item.key === key);

            if (exists) {
                return current.filter(item => item.key !== key);
            }

            const existing = subjects.find(item =>
                Number(item.ClassId) === Number(editingClassId) &&
                Number(item.StreamId) === Number(streamId) &&
                item.SubjectName?.trim().toLowerCase() ===
                subject.SubjectName.trim().toLowerCase()
            );

            return [
                ...current,
                {
                    key,
                    subjectId: existing
                        ? String(existing.SubjectId)
                        : String(subject.SubjectId),
                    subjectName: subject.SubjectName,
                    streamId: String(streamId),
                    maximumMarks: String(existing?.MaximumMarks ?? 100)
                }
            ];
        });
    };

    // UPDATE MAXIMUM MARKS
    const updateMarks = (key, value) => {
        setSelectedSubjects(current =>
            current.map(item =>
                item.key === key
                    ? { ...item, maximumMarks: value }
                    : item
            )
        );
    };

    // ADD NEW SUBJECT
    const addNewSubject = () => {
        const name = newSubjectName.trim();

        if (!name) {
            setError('Enter a subject name.');
            return;
        }

        if (!selectedStreams.length) {
            setError('Select at least one stream first.');
            return;
        }

        const alreadyExists = subjectCatalog.some(
            subject =>
                subject.SubjectName.trim().toLowerCase() ===
                name.toLowerCase()
        );

        if (alreadyExists) {
            setError('This subject already exists. Select it from the list.');
            return;
        }

        const duplicateSelection = selectedSubjects.some(
            item =>
                item.subjectName.trim().toLowerCase() ===
                name.toLowerCase() &&
                selectedStreams.includes(item.streamId)
        );

        if (duplicateSelection) {
            setError('This subject is already selected.');
            return;
        }

        const newItems = selectedStreams.map(streamId => ({
            key: subjectKey(name, streamId),
            subjectId: '',
            subjectName: name,
            streamId,
            maximumMarks: '100'
        }));

        setSelectedSubjects(current => [
            ...current,
            ...newItems
        ]);

        setNewSubjectName('');
        setError('');
    };

    // VALIDATION
    const validate = () => {
        if (!className.trim()) {
            return 'Please enter the class name.';
        }

        if (!selectedStreams.length && !newStreamName.trim()) {
            return 'Select or create at least one stream.';
        }

        if (!selectedSubjects.length) {
            return 'Select at least one subject.';
        }

        for (const item of selectedSubjects) {
            const marks = Number(item.maximumMarks);

            if (
                !Number.isInteger(marks) ||
                marks < 1 ||
                marks > 10000
            ) {
                return `Invalid maximum marks for ${item.subjectName}.`;
            }
        }

        const duplicateKeys = selectedSubjects.map(
            item => item.key
        );

        if (new Set(duplicateKeys).size !== duplicateKeys.length) {
            return 'Duplicate subjects are not allowed in the same stream.';
        }

        return '';
    };

    // CREATE OR GET STREAM IDS
    const getStreamIds = async () => {
        const ids = selectedStreams.map(Number);

        if (newStreamName.trim()) {
            const response = await API.post('/streams/create', {
                streamName: newStreamName.trim()
            });

            const newId = response.data.stream?.StreamId;

            if (!newId) {
                throw new Error('New stream ID was not returned.');
            }

            ids.push(Number(newId));
        }

        return [...new Set(ids)];
    };

    // SAVE SUBJECTS
    const saveSubjects = async (classId, streamIds) => {
        const response = await API.get('/subjects');
        const existingSubjects = response.data.subjects || [];

        for (const item of selectedSubjects) {
            const streamId = Number(item.streamId);

            if (!streamIds.includes(streamId)) {
                throw new Error(
                    `Invalid stream for ${item.subjectName}.`
                );
            }

            const existing = existingSubjects.find(subject =>
                Number(subject.ClassId) === Number(classId) &&
                Number(subject.StreamId) === streamId &&
                subject.SubjectName?.trim().toLowerCase() ===
                item.subjectName.trim().toLowerCase()
            );

            const payload = {
                subjectName: item.subjectName.trim(),
                subjectCode: existing?.SubjectCode || '',
                maximumMarks: Number(item.maximumMarks)
            };

            if (existing) {
                await API.put(
                    `/subjects/${existing.SubjectId}`,
                    payload
                );
            } else {
                await API.post('/subjects/create', {
                    classId: Number(classId),
                    streamId,
                    ...payload
                });
            }
        }
    };

    // SAVE CLASS
    const save = async event => {
        event.preventDefault();

        setError('');
        setMessage('');

        const validation = validate();

        if (validation) {
            setError(validation);
            return;
        }

        setSaving(true);

        try {
            let streamIds = [...selectedStreams.map(Number)];

            if (newStreamName.trim()) {
                const streamResponse = await API.post('/streams/create', {
                    streamName: newStreamName.trim()
                });
                const streamId = Number(streamResponse.data.stream?.StreamId);
                if (!streamId) throw new Error('New stream ID was not returned.');
                streamIds = [...new Set([...streamIds, streamId])];
            }

            const payload = {
                className: className.trim(),
                streamIds,
                subjects: selectedSubjects
                    .filter(item => streamIds.includes(Number(item.streamId)))
                    .map(item => ({
                        streamId: Number(item.streamId),
                        subjectName: item.subjectName,
                        maximumMarks: Number(item.maximumMarks)
                    }))
            };

            const response = editingClassId
                ? await API.put(`/classes/${editingClassId}/configuration`, payload)
                : await API.post('/classes/configuration', payload);

            const successMessage = response.data.message ||
                (editingClassId ? 'Class updated successfully.' : 'Class created successfully.');
            reset();
            await load();
            setMessage(successMessage);

        } catch (err) {
            setError(
                err.response?.data?.message ||
                err.message ||
                'Unable to save class.'
            );

            await load();

        } finally {
            setSaving(false);
        }
    };

    // EDIT CLASS
    const editClass = item => {
        if (!item.IsActive) return;

        setEditingClassId(item.ClassId);
        setClassName(item.ClassName);

        const streamIds = (item.classStreams || [])
            .filter(mapping => mapping.IsActive !== false)
            .map(mapping => String(mapping.StreamId));

        setSelectedStreams(streamIds);

        const mappedSubjects = subjects.filter(subject =>
            Number(subject.ClassId) === Number(item.ClassId) &&
            subject.IsActive !== false
        );

        setSelectedSubjects(
            mappedSubjects.map(subject => ({
                key: subjectKey(
                    subject.SubjectName,
                    subject.StreamId
                ),
                subjectId: String(subject.SubjectId),
                subjectName: subject.SubjectName,
                streamId: String(subject.StreamId),
                maximumMarks: String(subject.MaximumMarks ?? 100)
            }))
        );

        setNewStreamName('');
        setNewSubjectName('');
        setError('');
        setMessage('');

        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    };

    const deleteClass = async (item) => {
        if (!window.confirm(`Delete ${item.ClassName}? This action cannot be undone.`)) return;
        try {
            setError('');
            const response = await API.delete(`/classes/${item.ClassId}`);
            setMessage(response.data.message);
            await load();
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to delete class.');
        }
    };

    // GET STREAM NAMES
    const getStreamNames = item =>
        streams
            .filter(stream =>
                (item.classStreams || []).some(
                    mapping =>
                        Number(mapping.StreamId) === Number(stream.StreamId) &&
                        mapping.IsActive !== false
                )
            )
            .map(stream => stream.StreamName)
            .join(', ') || '—';

    // GET SUBJECT NAMES
    const getSubjectNames = item =>
        [
            ...new Set(
                subjects
                    .filter(subject =>
                        Number(subject.ClassId) === Number(item.ClassId) &&
                        subject.IsActive !== false
                    )
                    .map(subject => subject.SubjectName)
            )
        ].join(', ') || '—';

    // SEARCH CLASSES
    const visibleClasses = useMemo(() => {
        const query = classSearch.trim().toLowerCase();

        if (!query) return classes;

        return classes.filter(item => {
            const values = [
                item.ClassName,
                getStreamNames(item),
                getSubjectNames(item)
            ];

            return values.some(value =>
                String(value).toLowerCase().includes(query)
            );
        });
    }, [classes, streams, subjects, classSearch]);

    return (
        <main className="admin-page class-creator-page">

           

            {/* ALERTS */}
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

            {/* CLASS FORM */}
            <form
                id="class-creator-form"
                className="admin-form class-creator-form"
                onSubmit={save}
                aria-busy={saving}
            >

                {/* CLASS NAME */}
                <div className="class-creator-section">
                    <label htmlFor="className">
                        Class Name
                    </label>

                    <input
                        id="className"
                        value={className}
                        onChange={e => setClassName(e.target.value)}
                        placeholder="Example: Class 12"
                        maxLength={100}
                        required
                        disabled={saving}
                    />
                </div>

                {/* STREAMS */}
                <fieldset className="class-creator-section">

                    <span className="class-section-title">Streams</span>
                    <div className="class-stream-list">
                        {streams
                            .filter(stream =>
                                stream.IsActive !== false ||
                                selectedStreams.includes(String(stream.StreamId))
                            )
                            .map(stream => (
                                <div className="class-stream-card" key={stream.StreamId}>
                                    <label className="class-stream-label">
                                        <input
                                            type="checkbox"
                                            checked={selectedStreams.includes(String(stream.StreamId))}
                                            onChange={() => toggleStream(stream.StreamId)}
                                            disabled={saving}
                                        />
                                        <span>{stream.StreamName}</span>
                                    </label>
                                </div>

                            ))}
                        <div className="class-section-heading">

                            <button
                                type="button"
                                className="class-stream-edit-button"
                                onClick={() => setStreamManagerOpen(open => !open)}
                                disabled={saving}
                                title={streamManagerOpen ? 'Close Manage Streams' : 'Manage Streams'}
                            >
                                <PencilEditIcon size={13} />
                                <span>{streamManagerOpen ? 'Close Streams' : 'Manage Streams'}</span>
                            </button>
                        </div>
                    </div>

                    {streamManagerOpen && (
                        <div className="class-stream-manager">
                            <div className="class-stream-create-row">
                                <input
                                    value={newStreamName}
                                    onChange={(event) => setNewStreamName(event.target.value)}
                                    placeholder="New stream name"
                                    maxLength={100}
                                    disabled={saving}
                                />
                                <button type="button" onClick={createStream} disabled={saving}>
                                    <Plus size={14} /> Create
                                </button>
                            </div>

                            <div className="class-stream-manager-list">
                                {streams.filter(stream => stream.IsActive !== false).map(stream => (
                                    <div className="class-stream-manager-row" key={stream.StreamId}>
                                        {editingStreamId === stream.StreamId ? (
                                            <>
                                                <input
                                                    value={streamEditName}
                                                    onChange={(event) => setStreamEditName(event.target.value)}
                                                    maxLength={100}
                                                />
                                                <button type="button" onClick={() => updateStream(stream.StreamId)}>Save</button>
                                                <button type="button" className="class-stream-manager-cancel" onClick={() => setEditingStreamId(null)}>Cancel</button>
                                            </>
                                        ) : (
                                            <>
                                                <span>{stream.StreamName}</span>
                                                <button type="button" onClick={() => startStreamEdit(stream)} title={`Edit ${stream.StreamName}`}>
                                                    <PencilEditIcon size={13} />
                                                </button>
                                                <button type="button" className="class-stream-manager-delete" onClick={() => deactivateStream(stream)} title={`Remove ${stream.StreamName}`}>
                                                    <Trash2 size={13} />
                                                </button>
                                            </>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </fieldset>

                {/* SUBJECTS */}
                <fieldset className="class-creator-section">
                    <legend>Subjects and Maximum Marks</legend>

                    {selectedStreams.map(streamId => {
                        const stream = streams.find(
                            item =>
                                String(item.StreamId) === streamId
                        );

                        return (
                            <div
                                className="class-stream-subject-group"
                                key={streamId}
                            >
                                <h4>
                                    {stream?.StreamName || 'New Stream'}
                                </h4>

                                <div className="class-creator-options">
                                    {subjectCatalog.map(subject => {
                                        const key = subjectKey(
                                            subject.SubjectName,
                                            streamId
                                        );

                                        const checked =
                                            selectedSubjects.some(
                                                item => item.key === key
                                            );

                                        return (
                                            <label key={key}>
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() =>
                                                        toggleSubject(
                                                            subject,
                                                            streamId
                                                        )
                                                    }
                                                    disabled={saving}
                                                />

                                                <span>
                                                    {subject.SubjectName}
                                                </span>
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}

                    {/* CREATE NEW SUBJECT */}
                    <div className="class-creator-inline class-new-subject">
                        <input
                            value={newSubjectName}
                            onChange={e =>
                                setNewSubjectName(e.target.value)
                            }
                            placeholder="Create new subject"
                            maxLength={100}
                            disabled={saving}
                        />

                        <button
                            type="button"
                            className="restore-action"
                            onClick={addNewSubject}
                            disabled={saving}
                        >
                            <Plus size={16} />
                            Add Subject
                        </button>
                    </div>
                </fieldset>
            </form>

            {/* SELECTED SUBJECTS */}
            <section className="class-selected-subjects-panel">
               

                {selectedSubjects.length === 0 ? (
                    <p className="class-selected-empty">
                        No subjects selected yet.
                    </p>
                ) : (
                    <div className="class-selected-subjects-table">
                        <table>
                            <thead>
                                <tr>
                                    <th>Subject</th>
                                    <th>Stream</th>
                                    <th>Maximum Marks</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {selectedSubjects.map(item => (
                                    <tr key={item.key}>
                                        <td>
                                            <strong>{item.subjectName}</strong>
                                        </td>
                                        <td>
                                            {streams.find(
                                                stream =>
                                                    String(stream.StreamId) === item.streamId
                                            )?.StreamName || 'New Stream'}
                                        </td>
                                        <td>
                                            <input
                                                type="number"
                                                min="1"
                                                max="10000"
                                                value={item.maximumMarks}
                                                onChange={e =>
                                                    updateMarks(item.key, e.target.value)
                                                }
                                                aria-label={`Maximum marks for ${item.subjectName}`}
                                                disabled={saving}
                                            />
                                        </td>
                                        <td>
                                            <button
                                                type="button"
                                                className="class-selected-remove"
                                                title="Remove subject"
                                                onClick={() =>
                                                    setSelectedSubjects(current =>
                                                        current.filter(
                                                            subject => subject.key !== item.key
                                                        )
                                                    )
                                                }
                                                disabled={saving}
                                            >
                                                <X size={15} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {/* CREATE / UPDATE CLASS */}
            <div className="class-creator-actions">
                <button
                    type="submit"
                    form="class-creator-form"
                    disabled={saving || loading}
                >
                    <Save size={16} />
                    {saving
                        ? 'Saving...'
                        : editingClassId
                            ? 'Update Class'
                            : 'Create Class'}
                </button>

                {editingClassId && (
                    <button
                        type="button"
                        className="restore-action"
                        onClick={reset}
                        disabled={saving}
                    >
                        Cancel Edit
                    </button>
                )}
            </div>

            {/* EXISTING CLASSES */}
            <section className="admin-table-panel">
                <div className="class-list-heading">
                  <div></div>
                    <label className="class-list-search">
                        <Search size={17} />
                        <input
                            type="search"
                            placeholder="Search classes..."
                            value={classSearch}
                            onChange={e =>
                                setClassSearch(e.target.value)
                            }
                        />
                    </label>
                </div>

                {loading ? (
                    <p>Loading classes...</p>
                ) : visibleClasses.length === 0 ? (
                    <p>No classes found.</p>
                ) : (
                    <div className="class-table-wrapper">
                        <table>
                            <thead>
                                <tr>
                                    <th>S.No.</th>
                                    <th>Class Name</th>
                                    <th>Stream</th>
                                    <th>Subjects</th>
                                    <th>Action</th>
                                </tr>
                            </thead>

                            <tbody>
                                {visibleClasses.map((item, index) => (
                                    <tr key={item.ClassId}>
                                        <td>{index + 1}</td>

                                        <td>
                                            <strong>
                                                {item.ClassName}
                                            </strong>
                                        </td>

                                        <td>
                                            {getStreamNames(item)}
                                        </td>

                                        <td>
                                            {getSubjectNames(item)}
                                        </td>

                                        <td>
                                            <div className="academic-row-actions class-creator-table-actions">

                                                {item.IsActive && (
                                                    <button
                                                        type="button"
                                                        title="Edit Class"
                                                        aria-label={`Edit ${item.ClassName}`}
                                                        className="save-btn"
                                                        onClick={() => editClass(item)}
                                                        disabled={saving}
                                                    >
                                                        <PencilEditIcon />
                                                    </button>
                                                )}

                                                <button
                                                    type="button"
                                                    title="Delete Class"
                                                    aria-label={`Delete ${item.ClassName}`}
                                                    className="icon-action"
                                                    onClick={() => deleteClass(item)}
                                                    disabled={saving}
                                                >
                                                    <Trash2 size={15} />
                                                </button>

                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </main>
    );
}

export default ClassCreator;