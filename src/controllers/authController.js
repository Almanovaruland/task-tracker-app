const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { sanitizeFreetext } = require('../utils/sanitizer');
const { AppError } = require('../middleware/errorHandler');

exports.register = async (req, res, next) => {
    try {
        const cleanName = sanitizeFreetext(req.body.name, 100);
        const cleanEmail = sanitizeFreetext(req.body.email, 100).toLowerCase();
        const { password, role } = req.body;

        if (!cleanName || !cleanEmail || !password) {
            throw new AppError('Nama, email, dan password wajib diisi.', 400, 'VALIDATION_ERROR');
        }

        const validRoles = ['manager', 'staff'];
        const cleanRole = role ? sanitizeFreetext(role, 20) : 'staff';
        if (!validRoles.includes(cleanRole)) {
            throw new AppError('Role harus bernilai manager atau staff.', 400, 'INVALID_ENUM');
        }

        const [existingUser] = await db.execute('SELECT id FROM users WHERE email = ?', [cleanEmail]);
        if (existingUser.length > 0) {
            throw new AppError('Email sudah terdaftar.', 400, 'EMAIL_EXISTS');
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await db.execute(
            'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
            [cleanName, cleanEmail, hashedPassword, cleanRole]
        );

        res.status(201).json({ status: 'success', message: 'Registrasi berhasil' });
    } catch (error) {
        next(error);
    }
};

exports.login = async (req, res, next) => {
    try {
        const cleanEmail = sanitizeFreetext(req.body.email, 100).toLowerCase();
        const { password } = req.body;

        if (!cleanEmail || !password) {
            throw new AppError('Email dan password wajib diisi.', 400, 'VALIDATION_ERROR');
        }

        const [users] = await db.execute('SELECT * FROM users WHERE email = ?', [cleanEmail]);
        if (users.length === 0) {
            throw new AppError('Email atau password salah.', 401, 'INVALID_CREDENTIALS');
        }

        const user = users[0];
        const isMatch = await bcrypt.compare(password, user.password_hash);
        if (!isMatch) {
            throw new AppError('Email atau password salah.', 401, 'INVALID_CREDENTIALS');
        }

        const payload = { id: user.id, role: user.role };
        const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '8h' });

        res.status(200).json({
            status: 'success',
            message: 'Login berhasil',
            token,
            users: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });
    } catch (error) {
        next(error);
    }
};