const db = require('../config/db');

// GET /api/users - Hanya mengambil user yang ber-role 'staff'
exports.getAllUsers = async (req, res, next) => {
    try {
        const [users] = await db.query(
            "SELECT id, name, email, role FROM users WHERE role = 'staff' ORDER BY name ASC"
        );
        res.status(200).json({ status: 'success', data: users });
    } catch (error) {
        next(error);
    }
};