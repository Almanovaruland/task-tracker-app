const db = require('../config/db');
const { sanitizeFreetext } = require('../utils/sanitizer');
const { AppError } = require('../middleware/errorHandler');

// GET /api/projects
exports.getAllProjects = async (req, res, next) => {
    try {
        const [projects] = await db.execute('SELECT * FROM projects ORDER BY id DESC');
        res.status(200).json({ status: 'success', data: projects });
    } catch (error) {
        next(error);
    }
};

// GET /api/projects/:id (Dibutuhkan oleh halaman ProjectDetail.jsx)
exports.getProjectById = async (req, res, next) => {
    try {
        const [projects] = await db.execute('SELECT * FROM projects WHERE id = ?', [req.params.id]);
        if (projects.length === 0) {
            throw new AppError('Project tidak ditemukan.', 404, 'PROJECT_NOT_FOUND');
        }
        res.status(200).json({ status: 'success', data: projects[0] });
    } catch (error) {
        next(error);
    }
};

// POST /api/projects (Manager Only)
exports.createProject = async (req, res, next) => {
    try {
        const cleanName = sanitizeFreetext(req.body.name, 150);
        const cleanDescription = sanitizeFreetext(req.body.description, 2000);

        if (!cleanName) {
            throw new AppError('Nama project wajib diisi.', 400, 'VALIDATION_ERROR');
        }

        const [result] = await db.execute(
            'INSERT INTO projects (name, description, created_by) VALUES (?, ?, ?)',
            [cleanName, cleanDescription, req.user.id]
        );

        const [newProject] = await db.execute('SELECT * FROM projects WHERE id = ?', [result.insertId]);

        res.status(201).json({
            status: 'success',
            message: 'Project berhasil dibuat',
            data: newProject[0]
        });
    } catch (error) {
        next(error);
    }
};

// PUT /api/projects/:id (Manager Only)
exports.updateProject = async (req, res, next) => {
    try {
        const [existing] = await db.execute('SELECT * FROM projects WHERE id = ?', [req.params.id]);
        if (existing.length === 0) {
            throw new AppError('Project tidak ditemukan.', 404, 'PROJECT_NOT_FOUND');
        }

        const cleanName = req.body.name ? sanitizeFreetext(req.body.name, 150) : existing[0].name;
        const cleanDescription = req.body.description !== undefined 
            ? sanitizeFreetext(req.body.description, 2000) 
            : existing[0].description;

        await db.execute(
            'UPDATE projects SET name = ?, description = ? WHERE id = ?',
            [cleanName, cleanDescription, req.params.id]
        );

        const [updatedProject] = await db.execute('SELECT * FROM projects WHERE id = ?', [req.params.id]);

        res.status(200).json({
            status: 'success',
            message: 'Project berhasil diperbarui',
            data: updatedProject[0]
        });
    } catch (error) {
        next(error);
    }
};

// DELETE /api/projects/:id (Manager Only)
exports.deleteProject = async (req, res, next) => {
    try {
        const [projectToDelete] = await db.execute('SELECT * FROM projects WHERE id = ?', [req.params.id]);
        if (projectToDelete.length === 0) {
            throw new AppError('Project tidak ditemukan.', 404, 'PROJECT_NOT_FOUND');
        }

        await db.execute('DELETE FROM projects WHERE id = ?', [req.params.id]);

        res.status(200).json({
            status: 'success',
            message: 'Project berhasil dihapus',
            data: projectToDelete[0]
        });
    } catch (error) {
        next(error);
    }
};