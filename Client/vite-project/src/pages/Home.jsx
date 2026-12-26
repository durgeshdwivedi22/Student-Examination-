import { Link } from 'react-router-dom';
import PublicHeader from '../shared/components/PublicHeader';
import PublicFooter from '../shared/components/PublicFooter';
import './Home.css';

function Home() {
    return (
        <div className="public-page">

            <PublicHeader />

            <main className="public-main">

                {/* HERO SECTION */}
                <section className="home-hero">

                    <div className="home-hero-container">

                        <div className="home-hero-content">

                            <span className="home-hero-label">
                                WELCOME TO DPS TECHNOLOGIES
                            </span>

                            <h1>
                                Transforming Ideas Into
                                <span> Digital Solutions</span>
                            </h1>

                            <p>
                                We deliver innovative software solutions
                                that help organisations simplify operations,
                                improve productivity and grow with technology.
                            </p>

                            <div className="home-hero-buttons">
                                <Link to="/services" className="hero-primary-btn">
                                    Explore Our Services <span>→</span>
                                </Link>

                                <Link to="/contact" className="hero-secondary-btn">
                                    Contact Us
                                </Link>
                            </div>

                            <div className="home-hero-highlights">
                                <div>
                                    <strong>Smart</strong>
                                    <span>Technology</span>
                                </div>

                                <div>
                                    <strong>Reliable</strong>
                                    <span>Solutions</span>
                                </div>

                                <div>
                                    <strong>Modern</strong>
                                    <span>Development</span>
                                </div>
                            </div>

                        </div>

                        <div className="home-hero-visual">

                            <div className="hero-visual-card">
                                <div className="hero-card-top">
                                    <span className="hero-card-dot"></span>
                                    <span className="hero-card-dot"></span>
                                    <span className="hero-card-dot"></span>
                                    <span className="hero-card-title">
                                        DPS DIGITAL SOLUTIONS
                                    </span>
                                </div>

                                <div className="hero-card-body">
                                    <div className="hero-card-icon">DPS</div>

                                    <h3>Technology for a Smarter Future</h3>

                                    <p>
                                        Building better digital experiences
                                        through innovation and technology.
                                    </p>

                                    <div className="hero-card-line"></div>
                                    <div className="hero-card-line short"></div>

                                    <div className="hero-card-footer">
                                        <span>Innovation</span>
                                        <span>Technology</span>
                                        <span>Growth</span>
                                    </div>
                                </div>
                            </div>

                        </div>

                    </div>

                </section>

            </main>

            <PublicFooter />

        </div>
    );
}

export default Home;