import { useNavigate } from 'react-router-dom';
import { Menu, UserRound, X } from 'lucide-react';
import { useState } from 'react';
import Sidebar from './Sidebar';
import './RoleLayout.css';

function RoleLayout({ title, basePath, links, children }) {
    const [open, setOpen] = useState(false);
    const [collapsed, setCollapsed] = useState(false);
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const displayName = user.name || user.fullName || user.email || 'User';
    const logout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        navigate('/login', { replace: true });
    };

    return (
        <div className={`role-shell${collapsed ? ' role-shell-collapsed' : ''}`}>
            <Sidebar
                title={title}
                basePath={basePath}
                links={links}
                isOpen={open}
                collapsed={collapsed}
                onNavigate={() => setOpen(false)}
                onLogout={logout}
                onToggleCollapse={() => setCollapsed((value) => !value)}
            />

            {open && <button type="button" className="role-overlay" aria-label="Close menu" onClick={() => setOpen(false)} />}

            <div className="role-main">
                <header className="role-topbar">
                    <button
                        type="button"
                        className="role-menu-button"
                        aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
                        aria-expanded={open}
                        onClick={() => setOpen(!open)}
                    >
                        {open ? <X size={22} /> : <Menu size={22} />}
                    </button>
                   
                     <div>
                        
                     </div>
                 
                  
                    <div className="role-topbar-user">
                        <div className="role-topbar-avatar" aria-hidden="true"><UserRound size={18} /></div>
                        <div className="role-topbar-user-copy">
                            <span>{title}</span>
                            <strong>{displayName}</strong>
                        </div>
                    </div>
                </header>
                <main className="role-content">{children}</main>
            </div>
        </div>
    );
}

export default RoleLayout;
