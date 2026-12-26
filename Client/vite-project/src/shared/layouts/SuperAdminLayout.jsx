import { Outlet } from 'react-router-dom';
import RoleLayout from '../components/RoleLayout';

const links = [
    { to: 'dashboard', label: 'Dashboard' },
    { to: 'schools', label: 'Schools' },
    { to: 'school-admins', label: 'School Admins' }
];

function SuperAdminLayout() {
    return (
        <RoleLayout title="Super Admin" basePath="/super-admin" links={links}>
            <Outlet />
        </RoleLayout>
    );
}

export default SuperAdminLayout;