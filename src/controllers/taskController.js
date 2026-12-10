const db = require('../config/db');
const socketConfig = require('../config/socket');
const { sanitizeFreetext } = require('../utils/sanitizer');
const { AppError } = require('../middleware/errorHandler');
const { getTaskWithAssignees } = require('../services/taskService');

// GET /api/tasks
exports.getAllTasks = async (req, res, next) => {
    try {
        const { q, status, priority, project_id, assignee_id, page = 1, limit = 100 } = req.query;
        const offset = (page - 1) * parseInt(limit);

        let query = `
            SELECT 
                t.*, 
                p.name AS project_name,
                GROUP_CONCAT(u.name SEPARATOR ', ') AS assignee_names,
                GROUP_CONCAT(u.id) AS assignee_ids
            FROM tasks t
            LEFT JOIN projects p ON t.project_id = p.id
            LEFT JOIN task_assignees ta ON t.id = ta.task_id
            LEFT JOIN users u ON ta.user_id = u.id
            WHERE 1=1
        `;
        const queryParams = [];

        if (req.user && req.user.role === 'staff') {
            query += ` AND t.id IN (SELECT task_id FROM task_assignees WHERE user_id = ?)`;
            queryParams.push(req.user.id);
        } else if (assignee_id) {
            query += ` AND t.id IN (SELECT task_id FROM task_assignees WHERE user_id = ?)`;
            queryParams.push(assignee_id);
        }

        if (q) {
            query += ` AND t.title LIKE ?`;
            queryParams.push(`%${sanitizeFreetext(q, 100)}%`);
        }
        if (status) {
            query += ` AND t.status = ?`;
            queryParams.push(status);
        }
        if (priority) {
            query += ` AND t.priority = ?`;
            queryParams.push(priority);
        }
        if (project_id) {
            query += ` AND t.project_id = ?`;
            queryParams.push(project_id);
        }

        query += ` GROUP BY t.id ORDER BY t.id ASC LIMIT ? OFFSET ?`;
        queryParams.push(parseInt(limit), parseInt(offset));

        const [tasks] = await db.query(query, queryParams);
        res.status(200).json({ status: 'success', data: tasks });
    } catch (error) {
        next(error);
    }
};

// GET /api/tasks/:id (Menggunakan helper getTaskWithAssignees)
exports.getTaskById = async (req, res, next) => {
    try {
        const task = await getTaskWithAssignees(req.params.id);
        if (!task) {
            throw new AppError('Tugas tidak ditemukan.', 404, 'TASK_NOT_FOUND');
        }
        res.status(200).json({ status: 'success', data: task });
    } catch (error) {
        next(error);
    }
};

// POST /api/tasks
exports.createTask = async (req, res, next) => {
    try {

        
        let { project_id, title, description, due_date, priority, assignees } = req.body;
        const created_by = req.user.id;

        title = sanitizeFreetext(title, 150);
        description = sanitizeFreetext(description, 2000);
        const cleanPriority = priority ? sanitizeFreetext(priority, 20) : 'medium';

        if (!project_id || !title || !due_date) {
            throw new AppError('Judul, ID Proyek, dan Tanggal Deadline (due_date) wajib diisi.', 400, 'VALIDATION_ERROR');
        }

        if (!['low', 'medium', 'high'].includes(cleanPriority)) {
            throw new AppError('Prioritas harus bernilai: low, medium, atau high.', 400, 'INVALID_ENUM');
        }

        const today = new Date().toISOString().split('T')[0];
        if (due_date < today) {
            throw new AppError('Tanggal deadline (due_date) tidak boleh diisi tanggal yang sudah lewat.', 400, 'INVALID_DUE_DATE');
        }

        const [projects] = await db.query('SELECT id FROM projects WHERE id = ?', [project_id]);
        if (projects.length === 0) {
            throw new AppError('Proyek yang dituju tidak ditemukan.', 404, 'PROJECT_NOT_FOUND');
        }

        if (assignees && Array.isArray(assignees)) {
            const uniqueCheck = new Set(assignees.map(Number));
            if (uniqueCheck.size !== assignees.length) {
                throw new AppError('Terdapat duplikat penugasan staff untuk task yang sama.', 400, 'DUPLICATE_ASSIGNEE');
            }
        }

        const [result] = await db.query(
            'INSERT INTO tasks (project_id, title, description, due_date, priority, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, NOW())',
            [project_id, title, description, due_date, cleanPriority, created_by]
        );
        const taskId = result.insertId;

        if (assignees && Array.isArray(assignees) && assignees.length > 0) {
            const pivotValues = assignees.map(userId => [taskId, userId]);
            await db.query('INSERT INTO task_assignees (task_id, user_id) VALUES ?', [pivotValues]);
        }

        const createdTask = await getTaskWithAssignees(taskId);

        try {
            const io = socketConfig.getIo();
            io.emit('task:created', createdTask);
            if (assignees && assignees.length > 0) {
                io.emit('task:assigned', { task_id: taskId, assignees: assignees.map(Number) });
            }
        } catch (socketErr) {
            console.error('Socket emit error:', socketErr);
        }

        res.status(201).json({
            status: 'success',
            message: 'Tugas berhasil dibuat',
            data: createdTask
        });
    } catch (error) {
        next(error);
    }
};

// PUT /api/tasks/:id
exports.updateTask = async (req, res, next) => {
    try {
        const { id } = req.params;
        let { title, description, due_date, priority, status } = req.body;

        const currentTask = await getTaskWithAssignees(id);
        if (!currentTask) {
            throw new AppError('Tugas tidak ditemukan.', 404, 'TASK_NOT_FOUND');
        }

        const cleanTitle = title ? sanitizeFreetext(title, 150) : currentTask.title;
        const cleanDesc = description !== undefined ? sanitizeFreetext(description, 2000) : currentTask.description;
        const cleanPriority = priority ? sanitizeFreetext(priority, 20) : currentTask.priority;
        const cleanStatus = status ? sanitizeFreetext(status, 20) : currentTask.status;
        const newDueDate = due_date || currentTask.due_date;

        if (!['low', 'medium', 'high'].includes(cleanPriority)) {
            throw new AppError('Priority harus low, medium, atau high.', 400, 'INVALID_ENUM');
        }
        if (!['todo', 'in_progress', 'done'].includes(cleanStatus)) {
            throw new AppError('Status harus todo, in_progress, atau done.', 400, 'INVALID_ENUM');
        }

        const today = new Date().toISOString().split('T')[0];
        if (due_date && due_date < today) {
            throw new AppError('Due date tidak boleh di masa lalu.', 400, 'INVALID_DUE_DATE');
        }

        await db.query(
            'UPDATE tasks SET title = ?, description = ?, due_date = ?, priority = ?, status = ?, updated_at = NOW() WHERE id = ?',
            [cleanTitle, cleanDesc, newDueDate, cleanPriority, cleanStatus, id]
        );

        const updatedTask = await getTaskWithAssignees(id);

        try {
            const io = socketConfig.getIo();
            io.emit('task:updated', updatedTask);
        } catch (socketErr) {
            console.error('Socket emit error:', socketErr);
        }

        res.status(200).json({ status: 'success', message: 'Detail tugas berhasil diperbarui.', data: updatedTask });
    } catch (error) {
        next(error);
    }
};

// POST /api/tasks/:id/assignees
exports.addAssignee = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { user_id } = req.body;

        if (!user_id) {
            throw new AppError('user_id wajib disertakan.', 400, 'VALIDATION_ERROR');
        }

        const task = await getTaskWithAssignees(id);
        if (!task) {
            throw new AppError('Tugas tidak ditemukan.', 404, 'TASK_NOT_FOUND');
        }

        await db.query('INSERT INTO task_assignees (task_id, user_id) VALUES (?, ?)', [id, user_id]);

        try {
            const io = socketConfig.getIo();
            io.emit('task:assigned', { task_id: Number(id), assignees: [Number(user_id)] });
        } catch (socketErr) {
            console.error('Socket emit error:', socketErr);
        }

        res.status(201).json({ status: 'success', message: 'Staff berhasil ditugaskan ke task.' });
    } catch (error) {
        next(error);
    }
};

// PUT /api/tasks/:id/status (Menggunakan helper getTaskWithAssignees)
exports.updateTaskStatus = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { status } = req.body;
        const userId = req.user.id;
        const userRole = req.user.role;

        const cleanStatus = sanitizeFreetext(status, 20);
        if (!['todo', 'in_progress', 'done'].includes(cleanStatus)) {
            throw new AppError('Status tidak valid. Pilihan: todo, in_progress, done.', 400, 'INVALID_ENUM');
        }

        const task = await getTaskWithAssignees(id);
        if (!task) {
            throw new AppError('Tugas tidak ditemukan.', 404, 'TASK_NOT_FOUND');
        }

        if (userRole === 'staff' && !task.assignee_ids.includes(Number(userId))) {
            throw new AppError('Akses ditolak. Anda bukan assignee tugas ini.', 403, 'FORBIDDEN_ACTION');
        }

        await db.query('UPDATE tasks SET status = ?, updated_at = NOW() WHERE id = ?', [cleanStatus, id]);

        const updatedTask = await getTaskWithAssignees(id);

        try {
            const io = socketConfig.getIo();
            io.emit('task:updated', updatedTask);
        } catch (socketErr) {
            console.error('Socket emit error:', socketErr);
        }

        res.status(200).json({ status: 'success', message: 'Status tugas berhasil diperbarui', data: updatedTask });
    } catch (error) {
        next(error);
    }
};

// DELETE /api/tasks/:id
exports.deleteTask = async (req, res, next) => {
    try {
        const task = await getTaskWithAssignees(req.params.id);
        if (!task) {
            throw new AppError('Tugas tidak ditemukan.', 404, 'TASK_NOT_FOUND');
        }

        await db.query('DELETE FROM tasks WHERE id = ?', [req.params.id]);
        res.status(200).json({ status: 'success', message: 'Tugas berhasil dihapus' });
    } catch (error) {
        next(error);
    }
};

// GET /api/stats
exports.getTaskStats = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const role = req.user.role;

        let projectQuery = '';
        let statsQuery = '';
        let overdueQuery = '';
        let queryParams = [];

        if (role === 'manager') {
            projectQuery = 'SELECT COUNT(id) AS total_projects FROM projects';
            statsQuery = `
                SELECT 
                    COUNT(id) AS total_tasks,
                    IFNULL(SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END), 0) AS completed_tasks,
                    IFNULL(SUM(CASE WHEN status = 'todo' THEN 1 ELSE 0 END), 0) AS todo_tasks,
                    IFNULL(SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END), 0) AS in_progress_tasks
                FROM tasks
            `;
            overdueQuery = `SELECT COUNT(id) AS overdue_tasks FROM tasks WHERE due_date < CURDATE() AND status != 'done'`;
        } else {
            projectQuery = `
                SELECT COUNT(DISTINCT t.project_id) AS total_projects 
                FROM tasks t JOIN task_assignees ta ON t.id = ta.task_id WHERE ta.user_id = ?
            `;
            statsQuery = `
                SELECT 
                    COUNT(t.id) AS total_tasks,
                    IFNULL(SUM(CASE WHEN t.status = 'done' THEN 1 ELSE 0 END), 0) AS completed_tasks,
                    IFNULL(SUM(CASE WHEN t.status = 'todo' THEN 1 ELSE 0 END), 0) AS todo_tasks,
                    IFNULL(SUM(CASE WHEN t.status = 'in_progress' THEN 1 ELSE 0 END), 0) AS in_progress_tasks
                FROM tasks t JOIN task_assignees ta ON t.id = ta.task_id WHERE ta.user_id = ?
            `;
            overdueQuery = `
                SELECT COUNT(t.id) AS overdue_tasks
                FROM tasks t JOIN task_assignees ta ON t.id = ta.task_id
                WHERE t.due_date < CURDATE() AND t.status != 'done' AND ta.user_id = ?
            `;
            queryParams = [userId];
        }

        const [projectResult] = await db.query(projectQuery, queryParams);
        const [taskStatsResult] = await db.query(statsQuery, queryParams);
        const [overdueResult] = await db.query(overdueQuery, queryParams);

        res.status(200).json({
            status: 'success',
            data: {
                total_projects: projectResult[0].total_projects || 0,
                total_tasks: taskStatsResult[0].total_tasks || 0,
                completed_tasks: taskStatsResult[0].completed_tasks || 0,
                todo_tasks: taskStatsResult[0].todo_tasks || 0,
                in_progress_tasks: taskStatsResult[0].in_progress_tasks || 0,
                overdue_tasks: overdueResult[0].overdue_tasks || 0
            }
        });
    } catch (error) {
        next(error);
    }
};