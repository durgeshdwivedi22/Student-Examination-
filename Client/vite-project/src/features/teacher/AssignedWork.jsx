import { useEffect, useState } from 'react';
import API from '../../shared/services/api';
import '../../features/school-admin/SchoolAdminPage.css';

function AssignedWork() {
    const [assignments, setAssignments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        API.get('/teacher-assignments/mine')
            .then((response) => {
                setAssignments(response.data.assignments || []);
            })
            .catch((err) => {
                setError(
                    err.response?.data?.message ||
                    'Unable to load assigned classes.'
                );
            })
            .finally(() => {
                setLoading(false);
            });
    }, []);

    return (
        <div className="admin-page assigned-work-page">

            {error && (
                <div className="admin-alert" role="alert">
                    {error}
                </div>
            )}

            {loading ? (
                <p className="assigned-work-loading">
                    Loading assigned classes...
                </p>
            ) : (
                <div className="admin-table-panel">

                    {assignments.length === 0 ? (
                        <p className="assigned-work-empty">
                            No assigned classes were found.
                        </p>
                    ) : (
                        <table>
                            <thead>
                                <tr>
                                    <th>Examination Name</th>
                                    <th>Class Name</th>
                                    <th>Stream Name</th>
                                    <th>Subject Name</th>
                                </tr>
                            </thead>

                            <tbody>
                                {assignments.map((item) => (
                                    <tr key={item.AssignmentId}>
                                        <td>{item.ExamName}</td>
                                        <td>{item.ClassName}</td>
                                        <td>{item.StreamName || '—'}</td>
                                        <td>{item.SubjectName}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}

                </div>
            )}

        </div>
    );
}

export default AssignedWork;