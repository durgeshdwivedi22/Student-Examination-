import { Outlet } from 'react-router-dom';
import RoleLayout from '../components/RoleLayout';

const links = [
   
  
    { to: 'classes', label: 'Class' },
    { to: 'students', label: 'Students' },
    { to: 'examinations', label: 'Examination' },
    { to: 'create-teacher', label: 'Create Teacher' },
    { to: 'teacher-assignment', label: 'Teacher Assignment' }
];

function SchoolAdminLayout() {
    return (
        <RoleLayout title="School Admin" basePath="/school-admin" links={links}>
            <Outlet />
            <footer className="school-admin-icon-credit">
                <a href="https://www.flaticon.com/free-icons/pencil" title="Pencil icons" target="_blank" rel="noreferrer">
                    Pencil icons created by Izwar Muis - Flaticon
                </a>
            </footer>
        </RoleLayout>
    );
}

export default SchoolAdminLayout;