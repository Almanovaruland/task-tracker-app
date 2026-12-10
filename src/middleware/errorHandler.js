class AppError extends Error {
    constructor(message, statusCode, code) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        Error.captureStackTrace(this, this.constructor);
    }
}

const errorHandler = (err, req, res, next) => {
    console.error(`[EXPRESS ERROR] ${req.method} ${req.originalUrl} ->`, err.message);

    // 1. Error MySQL: Duplicate Key (misal: assign staff yang sama 2x)
    if (err.code === 'ER_DUP_ENTRY') {
        return res.status(400).json({
            code: 'DUPLICATE_ASSIGNEE',
            message: 'Data duplikat terdeteksi. Staff sudah ditugaskan pada item ini.'
        });
    }

    // 2. Error MySQL: Foreign Key tidak ditemukan (misal: user_id atau project_id tidak ada)
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
        return res.status(404).json({
            code: 'REFERENCE_NOT_FOUND',
            message: 'Data referensi (Project atau User) tidak ditemukan di database.'
        });
    }

    // 3. Error Parsing JSON Body rusak dari client
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        return res.status(400).json({
            code: 'INVALID_JSON',
            message: 'Format JSON pada request body tidak valid.'
        });
    }

    // 4. Error Token JWT (401 Unauthorized)
    if (err.name === 'JsonWebTokenError') {
        return res.status(401).json({
            code: 'INVALID_TOKEN',
            message: 'Token tidak valid.'
        });
    }

    if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
            code: 'TOKEN_EXPIRED',
            message: 'Token sudah kedaluwarsa. Silakan login kembali.'
        });
    }

    // 5. Fallback ke AppError atau 500 Internal Server Error
    const statusCode = err.statusCode || 500;
    const errorCode = err.code || 'INTERNAL_SERVER_ERROR';
    const message = statusCode === 500 
        ? 'Terjadi kesalahan internal pada server.' 
        : err.message;

    res.status(statusCode).json({
        message,
        code: errorCode
    });
};

module.exports = { AppError, errorHandler };