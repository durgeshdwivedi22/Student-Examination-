

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    GraduationCap,
    Monitor,
    Code,
    ShieldCheck,
    Eye,
    EyeOff
} from 'lucide-react';

import API from '../../shared/services/api';
import './Login.css';

function Login() {
    const navigate = useNavigate();

    const [showPassword, setShowPassword] = useState(false);

    const [formData, setFormData] = useState({
        email: '',
        password: ''
    });

    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        setError('');
        setLoading(true);

        try {
            const response = await API.post('/auth/login', formData);

            const { token, user } = response.data;

            if (!token || !user || !user.role) {
                throw new Error('Invalid login response from server');
            }

            localStorage.setItem('token', token);
            localStorage.setItem('user', JSON.stringify(user));

            switch (user.role) {
                case 'SUPER_ADMIN':
                    navigate('/super-admin/dashboard', { replace: true });
                    break;

                case 'SCHOOL_ADMIN':
                    navigate('/school-admin/dashboard', { replace: true });
                    break;

                case 'TEACHER':
                    navigate('/teacher/dashboard', { replace: true });
                    break;

                default:
                    localStorage.removeItem('token');
                    localStorage.removeItem('user');
                    setError('Invalid user role');
            }

        } catch (err) {
            if (!err.response) {
                setError(
                    'Cannot reach the server. Make sure the backend is running on port 5000.'
                );
            } else {
                setError(
                    err.response.data?.message ||
                    'Login failed. Please check your credentials.'
                );
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="portal-page">

            {/* LEFT SIDE - ADVERTISEMENT */}

            <section className="portal-ad-section">

                <div className="portal-ad-content">

                    <span className="portal-ad-tag">
                        TECHNOLOGY THAT EMPOWERS
                    </span>

                    <h1>
                        Smart Solutions.
                        <br />
                        <span>Better Future.</span>
                    </h1>

                    <p className="portal-ad-description">
                        Empowering businesses and educational institutions
                        with innovative technology, intelligent software
                        solutions and digital transformation.
                    </p>

                    <div className="portal-products">

                        <div className="portal-product-item">
                            <div className="portal-product-icon">
                                <GraduationCap size={23} />
                            </div>

                            <div>
                                <h3>Education Management</h3>
                                <p>
                                    Smart school and examination management
                                    solutions.
                                </p>
                            </div>
                        </div>

                        <div className="portal-product-item">
                            <div className="portal-product-icon">
                                <Monitor size={23} />
                            </div>

                            <div>
                                <h3>Business Software</h3>
                                <p>
                                    Powerful digital tools for modern businesses.
                                </p>
                            </div>
                        </div>

                        <div className="portal-product-item">
                            <div className="portal-product-icon">
                                <Code size={23} />
                            </div>

                            <div>
                                <h3>Custom Development</h3>
                                <p>
                                    Tailored web applications and software solutions.
                                </p>
                            </div>
                        </div>

                    </div>

                    <div className="portal-ad-footer">
                        <ShieldCheck size={17} />
                        <span>
                            Building Technology. Creating Opportunities.
                        </span>
                    </div>

                </div>

            </section>


            {/* RIGHT SIDE - LOGIN */}

            <section className="portal-login-section">

                <div className="portal-login-card">

                    <div className="portal-login-heading">

                        <div className="portal-company-logo">
                            <img
                                src="/images/FaceBook boost (1).png"
                                alt="DPS Technologies"
                            />
                        </div>

                        <span>WELCOME BACK</span>

                        <h2>Sign In</h2>

                        <p>
                            Please enter your credentials to access your account.
                        </p>

                    </div>


                    <form onSubmit={handleSubmit}>

                        {error && (
                            <div className="portal-error">
                                {error}
                            </div>
                        )}


                        {/* EMAIL FIELD */}

                        <div className="portal-field">

                            <label htmlFor="email">
                                Email Address
                            </label>

                            <input
                                type="email"
                                id="email"
                                name="email"
                                placeholder="Enter your email"
                                value={formData.email}
                                onChange={handleChange}
                                autoComplete="username"
                                required
                            />

                        </div>


                        {/* PASSWORD FIELD */}

                        <div className="portal-field">

                            <label htmlFor="password">
                                Password
                            </label>

                            <div className="password-input-wrapper">

                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    id="password"
                                    name="password"
                                    placeholder="Enter your password"
                                    value={formData.password}
                                    onChange={handleChange}
                                    autoComplete="current-password"
                                    required
                                />

                                <button
                                    type="button"
                                    className="password-toggle"
                                    onClick={() => setShowPassword(!showPassword)}
                                    aria-label={
                                        showPassword
                                            ? 'Hide password'
                                            : 'Show password'
                                    }
                                >
                                    {showPassword ? (
                                        <EyeOff size={19} />
                                    ) : (
                                        <Eye size={19} />
                                    )}
                                </button>

                            </div>

                        </div>


                        {/* LOGIN BUTTON */}

                        <button
                            type="submit"
                            className="portal-login-button"
                            disabled={loading}
                        >
                            {loading ? 'Please wait...' : 'Login'}
                        </button>

                    </form>


                    <div className="portal-login-footer">
                        <p>
                            © 2026 DPS Technologies. All rights reserved.
                        </p>
                    </div>

                </div>

            </section>

        </div>
    );
}

export default Login;
