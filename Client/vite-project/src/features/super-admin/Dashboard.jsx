import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import {
    School,
    UserCog,
    ShieldCheck,
    Activity,
    CalendarDays
} from 'lucide-react';

import API from '../../shared/services/api';

import './Dashboard.css';

function Dashboard() {

    const [stats, setStats] = useState({
        totalSchools: 0,
        totalSchoolAdmins: 0,
        totalTeachers: 0,
        totalStudents: 0,
        totalClasses: 0,
        totalExaminations: 0
    });

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const currentDate = new Intl.DateTimeFormat(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric'
    }).format(new Date());

    useEffect(() => {
        let cancelled = false;
        API.get('/dashboard/super-admin')
            .then((response) => {
                if (cancelled) return;
                const data = response.data.data || response.data;
                setStats({
                    totalSchools: data.TotalSchools ?? data.totalSchools ?? 0,
                    totalSchoolAdmins: data.TotalSchoolAdmins ?? data.totalSchoolAdmins ?? 0,
                  
                });
            })
            .catch((err) => {
                if (!cancelled) {
                    setError(err.response?.data?.message || 'Unable to load dashboard statistics.');
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => { cancelled = true; };
    }, []);

    const cards = [
        {
            title: 'Total Schools',
            value: stats.totalSchools,
            icon: <School size={25} />,
            color: 'blue',
            description: 'Manage registered schools',
            to: '/super-admin/schools'
        },
        {
            title: 'School Administrators',
            value: stats.totalSchoolAdmins,
            icon: <UserCog size={25} />,
            color: 'purple',
            description: 'Manage administrator accounts',
            to: '/super-admin/school-admins'
        }
       
       
         
    ];

    return (

        <div className="super-admin-page">
            <main className="dashboard-container">

                {/* Welcome Section */}

                <section className="dashboard-welcome">

                    <div>
                        <span className="welcome-label">
                            ADMINISTRATION
                        </span>

                        <h1>Super Admin Dashboard</h1>

                        <p>
                            Welcome back! Manage your School Examination
                            Management System from one place.
                        </p>
                    </div>

                    <div className="dashboard-welcome-aside">
                        <div className="dashboard-date">
                            <CalendarDays size={17} aria-hidden="true" />
                            <span>{currentDate}</span>
                        </div>
                        <div className="welcome-icon">
                            <ShieldCheck size={45} />
                        </div>
                    </div>

                </section>


                {/* Error */}

                {error && (
                    <div className="dashboard-error">
                        {error}
                    </div>
                )}

                <section className="dashboard-section">
                    <div className="section-heading">
                        <div>
                            <h2>System overview</h2>
                            <p>Current totals across the examination management system.</p>
                        </div>
                        <Activity size={21} />
                    </div>
                    {loading ? <p>Loading statistics...</p> : (
                        <div className="super-admin-stat-grid">
                            {cards.map((card) => {
                                const content = (
                                    <>
                                        <div className={`card-icon ${card.color}`}>{card.icon}</div>
                                        <div>
                                            <span>{card.title}</span>
                                            <strong>{card.value}</strong>
                                            <small className="dashboard-card-description">{card.description}</small>
                                        </div>
                                    </>
                                );

                                return card.to ? (
                                    <Link className="super-admin-stat-card super-admin-stat-link clickable-card" to={card.to} key={card.title}>
                                        {content}
                                    </Link>
                                ) : (
                                    <article className="super-admin-stat-card" key={card.title}>
                                        {content}
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </section>

                <section className="dashboard-section">
                    <div className="section-heading">
                        <div>
                            <h2>Manage schools and administrators</h2>
                            <p>Create, view, update, deactivate, and restore records.</p>
                        </div>
                        <UserCog size={21} />
                    </div>
                    <div className="super-admin-management">
                        <Link className="super-admin-management-link" to="/super-admin/schools">
                            <div>
                                <strong>School management</strong>
                                <span>Create schools, edit their details, and deactivate or reactivate them without deleting historical records.</span>
                            </div>
                            <School size={24} />
                        </Link>
                        <Link className="super-admin-management-link" to="/super-admin/school-admins">
                            <div>
                                <strong>School administrator management</strong>
                                <span>Create administrators, assign them to active schools, update account details, and manage account status.</span>
                            </div>
                            <UserCog size={24} />
                        </Link>
                    </div>
                </section>
            </main>

        </div>

    );

}

export default Dashboard;