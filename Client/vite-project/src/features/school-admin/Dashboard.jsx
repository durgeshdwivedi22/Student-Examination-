import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    ArrowUpRight,
    BarChart3,
    BookOpen,
    Building2,
    ClipboardList,
    GraduationCap,
    Layers3,
    Users
} from 'lucide-react';
import API from '../../shared/services/api';

function Dashboard() {
    const [stats, setStats] = useState(null);
    const [error, setError] = useState('');

    useEffect(() => {
        API.get('/dashboard/school-admin')
            .then((response) => setStats(response.data.data))
            .catch((err) => setError(err.response?.data?.message || 'Unable to load dashboard.'));
    }, []);

    const cards = stats ? [
        { label: 'Total Subjects', value: stats.TotalSubjects, description: 'View your academic subjects', to: '/school-admin/academic/subjects', icon: BookOpen },
        { label: 'Total Classes', value: stats.TotalClasses, description: 'Manage classes and sections', to: '/school-admin/academic/classes', icon: Building2 },
        { label: 'Total Teachers', value: stats.TotalTeachers, description: 'Open the teacher directory', to: '/school-admin/teachers', icon: GraduationCap },
        { label: 'Total Students', value: stats.TotalStudents, description: 'Open the student directory', to: '/school-admin/students', icon: Users },
        { label: 'Total Examinations', value: stats.TotalExaminations, description: 'View examinations and schedules', to: '/school-admin/examinations', icon: ClipboardList },
        { label: 'Total Sections', value: stats.TotalSections, description: 'View the school sections', to: '/school-admin/academic/sections', icon: Layers3 }
    ] : [];

    return (
        <div className="dashboard-page">
           
            {error && <div className="dashboard-alert">{error}</div>}
            <div className="dashboard-grid">
                {cards.map(({ label, value, description, to, icon: Icon }) => (
                    <Link className="dashboard-card dashboard-card-link" to={to} key={label}>
                        <span className="dashboard-card-label">
                            <span className="dashboard-metric-icon"><Icon size={18} aria-hidden="true" /></span>
                            {label}
                        </span>
                        <strong>{value}</strong>
                        <span className="dashboard-card-description">{description}</span>
                    </Link>
                ))}
            </div>
            <section className="dashboard-quick-actions" aria-label="Quick actions">
                <div className="dashboard-heading-copy">
                    <h2>Quick actions</h2>
                    <p>Go directly to common school administration tasks.</p>
                </div>
                <div className="teacher-action-links">
                    <Link className="teacher-action-button teacher-action-secondary" to="/school-admin/academic/streams">
                        <Layers3 size={17} aria-hidden="true" /> Manage streams <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                    <Link className="teacher-action-button teacher-action-secondary" to="/school-admin/results">
                        <BarChart3 size={17} aria-hidden="true" /> View results <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                    <Link className="teacher-action-button" to="/school-admin/report-cards">
                        <ClipboardList size={17} aria-hidden="true" /> Generate reports <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                </div>
            </section>
            {!stats && !error && <p>Loading statistics...</p>}
        </div>
    );
}

export default Dashboard;