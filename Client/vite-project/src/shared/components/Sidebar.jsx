import { NavLink } from 'react-router-dom';
import {
    BarChart3,
    BookOpen,
    CalendarDays,
    ClipboardList,
    FileText,
    GraduationCap,
    Grid2X2,
    LayoutDashboard,
    Layers3,
    LogOut,
    School,
    UserRound,
    Users
} from 'lucide-react';

const navigationIcons = {
    Dashboard: LayoutDashboard,
    Subjects: BookOpen,
    Streams: Layers3,
    Sections: Grid2X2,
    Classes: School,
    'Class Assignment': ClipboardList,
    Teachers: GraduationCap,
    Students: Users,
    Examinations: ClipboardList,
    Results: BarChart3,
    Reports: FileText,

    Schools: School,
    'School Admins': UserRound,
    'My Classes': School,
    'Exam Schedule': CalendarDays,

    Classwork: ClipboardList,
    'Enter Marks': ClipboardList
};

function Sidebar({ title, basePath, links, isOpen, collapsed, onNavigate, onLogout, onToggleCollapse }) {
    return (
        <aside className={isOpen ? 'role-sidebar role-sidebar-open' : 'role-sidebar'}>
            <div className="role-brand-copy" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '10px' }} >
                <img
                    src="/images/image.png"
                    alt="DPS Technology Logo"
                    style={{
                        width: '105px',
                        height: '90px',
                        objectFit: 'contain',
                        flexShrink: 0,
                        mixBlendMode: 'screen',
                        backgroundColor: 'transparent'
                    }}
                />
  </div>


            <nav className="role-nav">
                {links.map((link) => {
                    if (link.type === 'heading') {
                        return <div className="role-nav-heading" key={link.label}>{link.label}</div>;
                    }
                    const Icon = navigationIcons[link.label] || FileText;
                    return (
                        <NavLink
                            key={link.to}
                            to={`${basePath}/${link.to}`}
                            end={link.to === 'dashboard'}
                            title={collapsed ? link.label : undefined}
                            aria-label={link.label}
                            className={({ isActive }) =>
                                isActive ? 'role-nav-link role-nav-active' : 'role-nav-link'
                            }
                            onClick={onNavigate}
                        >
                            <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                            <span className="role-nav-label">{link.label}</span>
                        </NavLink>
                    );
                })}
            </nav>

            <div className="role-sidebar-footer">
                <button type="button" className="role-logout" onClick={onLogout} title={collapsed ? 'Log out' : undefined}>
                    <LogOut size={18} aria-hidden="true" />
                    <span>Log out</span>
                </button>
            </div>
        </aside >
    );
}

export default Sidebar;