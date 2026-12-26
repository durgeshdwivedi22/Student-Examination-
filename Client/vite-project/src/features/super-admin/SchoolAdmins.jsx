import { useEffect, useState } from 'react';
import API from '../../shared/services/api';

import {
    Edit,
    RotateCcw,
    Trash2,
    Search,
    ChevronLeft,
    ChevronRight,
    Plus,
    X
} from 'lucide-react';

import './Schools.css';

const emptyForm = {
    schoolId: '',
    fullName: '',
    email: '',
    password: ''
};

function SchoolAdmins() {

    const [schools, setSchools] = useState([]);
    const [admins, setAdmins] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    const [form, setForm] = useState(emptyForm);
    const [editingAdminId, setEditingAdminId] = useState(null);

    const [showForm, setShowForm] = useState(false);
    const [showInactive, setShowInactive] = useState(false);

    const [saving, setSaving] = useState(false);
    const [search, setSearch] = useState('');

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const recordsPerPage = 5;

    // Reset page when search or filter changes
    useEffect(() => {
        setCurrentPage(1);
    }, [search, showInactive]);

    // Load schools and administrators
    const load = async () => {
        try {

            const [schoolResponse, adminResponse] = await Promise.all([
                API.get('/schools'),
                API.get('/school-admin')
            ]);

            setSchools(schoolResponse.data.schools || []);
            setAdmins(adminResponse.data.admins || []);

        } catch (err) {

            setError(
                err.response?.data?.message ||
                'Unable to load school administrators.'
            );

        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    // Open create form
    const openCreate = () => {

        setEditingAdminId(null);
        setForm(emptyForm);

        setError('');
        setMessage('');

        setShowForm(true);
    };

    // Open edit form
    const openEdit = (admin) => {

        setEditingAdminId(admin.UserId);

        setForm({
            schoolId: String(admin.SchoolId || ''),
            fullName: admin.FullName || '',
            email: admin.Email || '',
            password: ''
        });

        setError('');
        setMessage('');

        setShowForm(true);
    };

    // Close form
    const resetForm = () => {

        setEditingAdminId(null);
        setForm(emptyForm);

        setShowForm(false);
    };

    // Create or update administrator
    const submit = async (event) => {

        event.preventDefault();

        setError('');
        setMessage('');
        setSaving(true);

        try {

            const payload = {
                ...form,
                schoolId: Number(form.schoolId)
            };

            const response = editingAdminId
                ? await API.put(
                    `/school-admin/${editingAdminId}`,
                    payload
                )
                : await API.post(
                    '/school-admin/create',
                    payload
                );

            setMessage(response.data.message);

            resetForm();

            await load();

        } catch (err) {

            setError(
                err.response?.data?.message ||
                `Unable to ${editingAdminId ? 'update' : 'create'} school administrator.`
            );

        } finally {
            setSaving(false);
        }
    };

    // Activate or deactivate administrator
    const setAdminActive = async (admin, active) => {

        if (!window.confirm(
            `${active ? 'Reactivate' : 'Remove'} ${admin.FullName}?`
        )) return;

        setError('');
        setMessage('');

        try {

            const response = await API.patch(
                `/school-admin/${admin.UserId}/${active ? 'activate' : 'deactivate'}`
            );

            setMessage(response.data.message);

            await load();

        } catch (err) {

            setError(
                err.response?.data?.message ||
                `Unable to ${active ? 'reactivate' : 'remove'} school administrator.`
            );
        }
    };

    // Filter administrators
    const visibleAdmins = admins.filter((admin) => {

        const matchesStatus =
            showInactive || Boolean(admin.IsActive);

        const matchesSearch =
            `${admin.FullName || ''} ${admin.Email || ''} ${admin.SchoolName || ''}`
                .toLowerCase()
                .includes(search.toLowerCase());

        return matchesStatus && matchesSearch;
    });

    // Pagination calculations
    const totalPages = Math.ceil(
        visibleAdmins.length / recordsPerPage
    );

    const startIndex = (currentPage - 1) * recordsPerPage;

    const currentAdmins = visibleAdmins.slice(
        startIndex,
        startIndex + recordsPerPage
    );

    // Keep page valid
    useEffect(() => {

        if (currentPage > Math.max(totalPages, 1)) {
            setCurrentPage(Math.max(totalPages, 1));
        }

    }, [currentPage, totalPages]);

    return (

        <div className="schools-container super-admin-crud-page">

            {/* Page Heading */}

            <div className="schools-heading">

                <button
                    type="button"
                    className="add-school-btn"
                    onClick={openCreate}
                >
                    <Plus size={16} />
                    Add School Admin
                </button>

            </div>

            {/* Messages */}

            {error && (
                <div className="error-message">
                    {error}
                </div>
            )}

            {message && (
                <div className="success-message">
                    {message}
                </div>
            )}

            {/* Create / Update Form */}

            {showForm && (

                <form
                    onSubmit={submit}
                    className="school-form-panel"
                >

                  
                  
                           <div className="form-heading">
                            <h2>
                                {editingAdminId
                                   ? 'Update School Administrator'
                                : 'Create School Administrator'}
                            </h2>

                          
                             <button
                            type="button"
                            className="close-form-btn"
                            onClick={resetForm}
                            title="Close form"
                        >
                            <X size={19} />
                        </button>
                        </div>

                    <div className="school-form-grid">

                        {/* School */}

                        <div className="input-group">

                            <label htmlFor="admin-school">
                                School *
                            </label>

                            <select
                                id="admin-school"
                                value={form.schoolId}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        schoolId: e.target.value
                                    })
                                }
                                required
                            >

                                <option value="">
                                    Select active school
                                </option>

                                {schools
                                    .filter((school) => school.IsActive)
                                    .map((school) => (

                                        <option
                                            key={school.SchoolId}
                                            value={school.SchoolId}
                                        >
                                            {school.SchoolName}
                                        </option>

                                    ))}

                            </select>

                        </div>

                        {/* Full Name */}

                        <div className="input-group">

                            <label htmlFor="admin-name">
                                Full Name *
                            </label>

                            <input
                                id="admin-name"
                                type="text"
                                placeholder="Enter full name"
                                value={form.fullName}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        fullName: e.target.value
                                    })
                                }
                                required
                            />

                        </div>

                        {/* Email */}

                        <div className="input-group">

                            <label htmlFor="admin-email">
                                Email *
                            </label>

                            <input
                                id="admin-email"
                                type="email"
                                placeholder="Enter email address"
                                value={form.email}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        email: e.target.value
                                    })
                                }
                                required
                            />

                        </div>

                        {/* Password */}

                        <div className="input-group">

                            <label htmlFor="admin-password">

                                {editingAdminId
                                    ? 'New Password (Optional)'
                                    : 'Password *'}

                            </label>

                            <input
                                id="admin-password"
                                type="password"
                                minLength="6"
                                placeholder={
                                    editingAdminId
                                        ? 'Leave blank to keep current password'
                                        : 'At least 6 characters'
                                }
                                value={form.password}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        password: e.target.value
                                    })
                                }
                                required={!editingAdminId}
                            />

                        </div>

                    </div>

                    {/* Form Actions */}

                    <div className="form-actions">

                        <button
                            type="button"
                            className="cancel-btn"
                            onClick={resetForm}
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            className="save-btn"
                            disabled={
                                saving ||
                                schools.every((school) => !school.IsActive)
                            }
                        >

                            {saving
                                ? 'Saving...'
                                : editingAdminId
                                    ? 'Update Administrator'
                                    : 'Create Administrator'}

                        </button>

                    </div>

                    {!editingAdminId &&
                        schools.every((school) => !school.IsActive) && (

                            <p className="admin-form-hint">
                                Create or reactivate a school before adding its administrator.
                            </p>

                        )}

                </form>

            )}

            {/* Administrators Table */}

            <div className="schools-table-panel">

                <div className="table-toolbar">

                    <h2>
                        Administrators ({visibleAdmins.length})
                    </h2>

                    {/* Search */}

                    <div className="school-search">

                        <Search size={17} />

                        <input
                            type="text"
                            placeholder="Search administrators..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />

                    </div>

                    {/* Show Inactive */}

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
                        Loading administrators...
                    </p>

                ) : (

                    <div className="table-responsive">

                        <table>

                            <thead>

                                <tr>
                                    <th>Name</th>
                                    <th>Email</th>
                                    <th>School</th>
                                    <th>Status</th>
                                    <th>Action</th>
                                </tr>

                            </thead>

                            <tbody>

                                {currentAdmins.length > 0 ? (

                                    currentAdmins.map((admin) => (

                                        <tr key={admin.UserId}>

                                            <td>
                                                {admin.FullName}
                                            </td>

                                            <td>
                                                {admin.Email}
                                            </td>

                                            <td>

                                                {admin.SchoolName || '-'}

                                                {!admin.SchoolIsActive && (
                                                    <span className="admin-school-inactive">
                                                        {' '}(inactive)
                                                    </span>
                                                )}

                                            </td>

                                            <td>

                                                <span className={
                                                    admin.IsActive
                                                        ? 'status-active'
                                                        : 'status-inactive'
                                                }>

                                                    {admin.IsActive
                                                        ? 'Active'
                                                        : 'Inactive'}

                                                </span>

                                            </td>

                                          <td className="crud-actions">

    <button
        type="button"
        className="action-icon-btn edit-icon-btn"
        onClick={() => openEdit(admin)}
        title="Edit Administrator"
    >
        <Edit size={14} />
    </button>

    {admin.IsActive ? (

        <button
            type="button"
            className="action-icon-btn delete-icon-btn"
            onClick={() => setAdminActive(admin, false)}
            title="Delete Administrator"
        >
            <Trash2 size={14} />
        </button>

    ) : (

        <button
            type="button"
            className="action-icon-btn restore-icon-btn"
            disabled={!admin.SchoolIsActive}
            onClick={() => setAdminActive(admin, true)}
            title="Restore Administrator"
        >
            <RotateCcw size={14} />
        </button>

    )}

</td>

                                        </tr>

                                    ))

                                ) : (

                                    <tr>

                                        <td
                                            colSpan="5"
                                            className="empty-row"
                                        >
                                            No administrators found.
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

                            Showing {
                                visibleAdmins.length === 0
                                    ? 0
                                    : startIndex + 1
                            }

                            {' - '}

                            {Math.min(
                                startIndex + recordsPerPage,
                                visibleAdmins.length
                            )}

                            {' '}of {visibleAdmins.length} administrators

                        </div>

                        <div className="pagination-controls">

                            <button
                                type="button"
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
                                        type="button"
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
                                type="button"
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

        </div>

    );

}

export default SchoolAdmins;