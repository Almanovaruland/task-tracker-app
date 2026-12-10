const db = require('../config/db');

/**
 * Helper Service untuk mengambil 1 data task lengkap beserta nama project & daftar assignee-nya.
 * Menghilangkan duplikasi query JOIN di banyak endpoint.
 */
const getTaskWithAssignees = async (taskId) => {
    const [tasks] = await db.query(`
        SELECT 
            t.*, 
            p.name AS project_name,
            GROUP_CONCAT(u.id) AS assignee_ids,
            GROUP_CONCAT(u.name SEPARATOR ', ') AS assignee_names
        FROM tasks t
        LEFT JOIN projects p ON t.project_id = p.id
        LEFT JOIN task_assignees ta ON t.id = ta.task_id
        LEFT JOIN users u ON ta.user_id = u.id
        WHERE t.id = ?
        GROUP BY t.id
    `, [taskId]);

    if (tasks.length === 0) return null;

    const task = tasks[0];
    task.assignee_ids = task.assignee_ids 
        ? task.assignee_ids.split(',').map(Number) 
        : [];

    return task;
};

module.exports = { getTaskWithAssignees };