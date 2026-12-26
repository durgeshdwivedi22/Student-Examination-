const submitContactInquiry = (req, res) => {
    const { name, email, phone, subject, message } = req.body || {};

    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim() : '';
    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
    const cleanSubject = typeof subject === 'string' ? subject.trim() : '';
    const cleanMessage = typeof message === 'string' ? message.trim() : '';

    if (cleanName.length < 2) {
        return res.status(400).json({
            success: false,
            message: 'Please provide your full name (at least 2 characters).'
        });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
        return res.status(400).json({
            success: false,
            message: 'Please provide a valid email address.'
        });
    }

    const digits = cleanPhone.replace(/\D/g, '');
    if (digits.length < 7) {
        return res.status(400).json({
            success: false,
            message: 'Please provide a valid contact phone number.'
        });
    }

    if (!cleanSubject) {
        return res.status(400).json({
            success: false,
            message: 'Please select or enter an inquiry subject.'
        });
    }

    if (cleanMessage.length < 10) {
        return res.status(400).json({
            success: false,
            message: 'Please provide project or inquiry details (at least 10 characters).'
        });
    }

    const inquiryId = `INQ-${Date.now()}`;
    console.log(`[Contact Inquiry ${inquiryId}] ${cleanName} <${cleanEmail}> | ${cleanSubject}`);

    return res.status(201).json({
        success: true,
        message: 'Thank you for contacting us. Our engineering leadership will respond within one business day.',
        inquiryId
    });
};

module.exports = { submitContactInquiry };
