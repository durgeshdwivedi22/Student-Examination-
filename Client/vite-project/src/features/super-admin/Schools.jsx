import { useEffect, useState } from 'react';

import {
    Edit,
    Plus,
    RotateCcw,
    Search,
    Trash2,
    X,
    ChevronLeft,
    ChevronRight
} from 'lucide-react';

import API from '../../shared/services/api';
import './Schools.css';

const emptySchool = {
    schoolName: '',
    schoolCode: '',
    email: '',
    phone: '',
    address: '',
    affiliationNumber: ''
};

function Schools() {
    const [schools, setSchools] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [search, setSearch] = useState('');
    const [showForm, setShowForm] = useState(false);
    const [showInactive, setShowInactive] = useState(false);
    const [editingSchoolId, setEditingSchoolId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [formData, setFormData] = useState(emptySchool);

    // Pagination states
    const [currentPage, setCurrentPage] = useState(1);
    const recordsPerPage = 5;

    // Reset pagination when search or filter changes
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setCurrentPage(1);
    }, [search, showInactive]);

    // Fetch schools
    const fetchSchools = async () => {
        try {
            const response = await API.get('/schools');
            setSchools(response.data.schools || []);
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to load schools.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchSchools();
    }, []);

    const closeForm = () => {
        setShowForm(false);
        setEditingSchoolId(null);
        setFormData(emptySchool);
    };

    const openEditForm = (school) => {
        setEditingSchoolId(school.SchoolId);

        setFormData({
            schoolName: school.SchoolName || '',
            schoolCode: school.SchoolCode || '',
            email: school.Email || '',
            phone: school.Phone || '',
            address: school.Address || '',
            affiliationNumber: school.AffiliationNumber || ''
        });

        setError('');
        setShowForm(true);
    };

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        setError('');
        setMessage('');
        setSaving(true);

        try {
            const response = editingSchoolId
                ? await API.put(`/schools/${editingSchoolId}`, formData)
                : await API.post('/schools', formData);

            setMessage(
                response.data.message ||
                (editingSchoolId
                    ? 'School updated successfully.'
                    : 'School created successfully.')
            );

            closeForm();
            await fetchSchools();

        } catch (err) {
            setError(
                err.response?.data?.message ||
                `Unable to ${editingSchoolId ? 'update' : 'create'} school.`
            );
        } finally {
            setSaving(false);
        }
    };

    const setSchoolActive = async (school, active) => {
        const action = active ? 'reactivate' : 'remove';

        if (!window.confirm(
            `${active ? 'Reactivate' : 'Remove'} ${school.SchoolName}?`
        )) return;

        setError('');
        setMessage('');

        try {
            const response = await API.patch(
                `/schools/${school.SchoolId}/${active ? 'activate' : 'deactivate'}`
            );

            setMessage(response.data.message);
            await fetchSchools();

        } catch (err) {
            setError(
                err.response?.data?.message ||
                `Unable to ${action} school.`
            );
        }
    };

    // Filter and sort schools
    const filteredSchools = schools
        .filter((school) =>
            (showInactive || Boolean(school.IsActive)) &&
            `${school.SchoolName} ${school.SchoolCode} ${school.Email || ''}`
                .toLowerCase()
                .includes(search.toLowerCase())
        )
        .sort((a, b) => Number(a.SchoolId) - Number(b.SchoolId));

    // Pagination calculations
    const totalPages = Math.ceil(
        filteredSchools.length / recordsPerPage
    );

    const startIndex = (currentPage - 1) * recordsPerPage;

    const currentSchools = filteredSchools.slice(
        startIndex,
        startIndex + recordsPerPage
    );

    // Keep current page valid after deleting or deactivating records
    useEffect(() => {
        if (currentPage > Math.max(totalPages, 1)) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setCurrentPage(Math.max(totalPages, 1));
        }
    }, [currentPage, totalPages]);

    return (
        <div className="super-admin-page">

            <main className="schools-container">

                <div className="schools-heading">

                    <button
                        className="add-school-btn"
                        onClick={() => {
                            closeForm();
                            setError('');
                            setShowForm(true);
                        }}
                    >
                        <Plus size={17} />
                        Add New School
                    </button>

                </div>

                {message && (
                    <div className="success-message">{message}</div>
                )}

                {error && (
                    <div className="error-message">{error}</div>
                )}

                {showForm && (
                    <div className="school-form-panel">

                        <div className="form-heading">
                            <h2>
                                {editingSchoolId
                                    ? 'Edit School'
                                    : 'Register New School'}
                            </h2>

                          
                             <button
                            type="button"
                            className="close-form-btn"
                            onClick={closeForm}
                            title="Close form"
                        >
                            <X size={19} />
                        </button>
                        </div>

                        <form onSubmit={handleSubmit}>

                            <div className="school-form-grid">

                                <div className="input-group">
                                    <label>School Name *</label>
                                    <input
                                        name="schoolName"
                                        value={formData.schoolName}
                                        onChange={handleChange}
                                        required
                                    />
                                </div>

                                <div className="input-group">
                                    <label>School Code *</label>
                                    <input
                                        name="schoolCode"
                                        value={formData.schoolCode}
                                        onChange={handleChange}
                                        required
                                    />
                                </div>

                                <div className="input-group">
                                    <label>Email</label>
                                    <input
                                        type="email"
                                        name="email"
                                        value={formData.email}
                                        onChange={handleChange}
                                    />
                                </div>

                                <div className="input-group">
                                    <label>Phone</label>
                                    <input
                                        name="phone"
                                        value={formData.phone}
                                        onChange={handleChange}
                                    />
                                </div>

                                <div className="input-group">
                                    <label>Affiliation Number</label>
                                    <input
                                        name="affiliationNumber"
                                        value={formData.affiliationNumber}
                                        onChange={handleChange}
                                    />
                                </div>

                                <div className="input-group">
                                    <label>Address</label>
                                    <input
                                        name="address"
                                        value={formData.address}
                                        onChange={handleChange}
                                    />
                                </div>

                            </div>

                            <div className="form-actions">

                                <button
                                    type="button"
                                    className="cancel-btn"
                                    onClick={closeForm}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className="save-btn"
                                    disabled={saving}
                                >
                                    {saving
                                        ? 'Saving...'
                                        : editingSchoolId
                                            ? 'Update School'
                                            : 'Create School'}
                                </button>

                            </div>

                        </form>
                    </div>
                )}

                <div className="schools-table-panel">

                    <div className="table-toolbar">

                        <h2>Schools ({filteredSchools.length})</h2>

                        <div className="school-search">
                            <Search size={17} />

                            <input
                                placeholder="Search schools..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>

                        <label className="crud-toggle">
                            <input
                                type="checkbox"
                                checked={showInactive}
                                onChange={(event) =>
                                    setShowInactive(event.target.checked)
                                }
                            />
                            Show inactive
                        </label>

                    </div>

                    {loading ? (
                        <p className="table-message">
                            Loading schools...
                        </p>
                    ) : (

                        <div className="table-responsive">

                            <table>

                                <thead>
                                    <tr>
                                        <th>School ID</th>
                                        <th>School Name</th>
                                        <th>School Code</th>
                                        <th>Email</th>
                                        <th>Phone</th>
                                        <th>Status</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>

                                <tbody>

                                    {filteredSchools.length > 0 ? (

                                        currentSchools.map((school) => (

                                            <tr key={school.SchoolId}>

                                                <td>{school.SchoolId}</td>
                                                <td>{school.SchoolName}</td>
                                                <td>{school.SchoolCode}</td>
                                                <td>{school.Email || '-'}</td>
                                                <td>{school.Phone || '-'}</td>

                                                <td>
                                                    <span className={
                                                        school.IsActive
                                                            ? 'status-active'
                                                            : 'status-inactive'
                                                    }>
                                                        {school.IsActive
                                                            ? 'Active'
                                                            : 'Inactive'}
                                                    </span>
                                                </td>

                                              <td className="crud-actions">
    <button
        type="button"
        className="action-icon-btn edit-icon-btn"
        onClick={() => openEditForm(school)}
        title="Edit School"
    >
        <Edit size={14} />
    </button>

    {school.IsActive ? (
        <button
            type="button"
            className="action-icon-btn delete-icon-btn"
            onClick={() => setSchoolActive(school, false)}
            title="Deactivate School"
        >
            <Trash2 size={14} />
        </button>
    ) : (
        <button
            type="button"
            className="action-icon-btn restore-icon-btn"
            onClick={() => setSchoolActive(school, true)}
            title="Restore School"
        >
            <RotateCcw size={14} />
        </button>
    )}
</td>

                                            </tr>

                                        ))

                                    ) : (

                                        <tr>
                                            <td colSpan="7" className="empty-row">
                                                No schools found.
                                            </td>
                                        </tr>

                                    )}

                                </tbody>

                            </table>

                        </div>

                    )}

                    {/* Pagination */}
                    {!loading && (
                        <div className="pagination-container">

                            <div className="pagination-info">
                                Showing {filteredSchools.length === 0
                                    ? 0
                                    : startIndex + 1}
                                -
                                {Math.min(
                                    startIndex + recordsPerPage,
                                    filteredSchools.length
                                )}
                                {' '}of {filteredSchools.length} schools
                            </div>

                            <div className="pagination-controls">

                                <button
                                    disabled={currentPage === 1}
                                    onClick={() =>
                                        setCurrentPage(prev => prev - 1)
                                    }
                                >
                                    <ChevronLeft size={16} />
                                    Previous
                                </button>

                                {Array.from(
                                    { length: totalPages },
                                    (_, index) => (

                                        <button
                                            key={index + 1}
                                            className={
                                                currentPage === index + 1
                                                    ? 'active'
                                                    : ''
                                            }
                                            onClick={() =>
                                                setCurrentPage(index + 1)
                                            }
                                        >
                                            {index + 1}
                                        </button>

                                    )
                                )}

                                <button
                                    disabled={
                                        currentPage === totalPages ||
                                        totalPages === 0
                                    }
                                    onClick={() =>
                                        setCurrentPage(prev => prev + 1)
                                    }
                                >
                                    Next
                                    <ChevronRight size={16} />
                                </button>

                            </div>

                        </div>
                    )}

                </div>

            </main>

        </div>
    );
}

export default Schools;