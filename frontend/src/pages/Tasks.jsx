import { useState, useEffect, useMemo, useCallback } from 'react';
import { useReactTable, getCoreRowModel, getSortedRowModel, flexRender } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { Search, Plus, PlusCircle, ArrowUpDown, ArrowUp, ArrowDown, Calendar } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { initiateSocketConnection } from '../services/socket';
import TaskForm from '../components/TaskForm';
import { TableSkeleton, EmptyState, ErrorState } from '../components/UXStates';

const Tasks = () => {
    const [tasks, setTasks] = useState([]);
    const [showForm, setShowForm] = useState(false);
    const [search, setSearch] = useState('');
    const [filterStatus, setFilterStatus] = useState('');
    const [page, setPage] = useState(1);
    const [sorting, setSorting] = useState([]); 
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const limit = 10;

    const user = JSON.parse(localStorage.getItem('user')) || {};
    const isManager = user.role === 'manager';

    const fetchTasks = useCallback(async (isSilent = false) => {
        if (!isSilent) setIsLoading(true);
        setError(null);
        try {
            const res = await api.get('/tasks', { params: { q: search, status: filterStatus, page, limit } });
            setTasks(res.data.data || []);
        } catch { 
            setError("Gagal memuat daftar tugas. Periksa koneksi Anda."); 
        } finally { 
            if (!isSilent) setIsLoading(false); 
        }
    }, [search, filterStatus, page, limit]);

    useEffect(() => { 
        fetchTasks(); 

        const socket = initiateSocketConnection();
        const handleRealtimeRefresh = () => fetchTasks(true);

        socket.on('task:created', handleRealtimeRefresh);
        socket.on('task:updated', handleRealtimeRefresh);

        return () => {
            socket.off('task:created', handleRealtimeRefresh);
            socket.off('task:updated', handleRealtimeRefresh);
        };
    }, [fetchTasks]);

    const columns = useMemo(() => [
        { 
            header: 'Title', 
            accessorKey: 'title', 
            cell: info => (
                <Link to={`/tasks/${info.row.original.id}`} className="font-bold text-[#362765] hover:text-pink-500 transition-colors underline-offset-4 hover:underline">
                    {info.getValue()}
                </Link>
            ) 
        },
        { header: 'Project', accessorKey: 'project_name', cell: info => info.getValue() || '-' },
        { header: 'Assignee', accessorKey: 'assignee_names', cell: info => info.getValue() || <span className="text-gray-400 text-xs italic">Unassigned</span> },
        { header: 'Due Date', accessorKey: 'due_date', cell: info => dayjs(info.getValue()).format('DD MMM YYYY') },
        { 
            header: 'Priority', 
            accessorKey: 'priority',
            cell: info => {
                const colors = { high: 'bg-pink-100 text-pink-600', medium: 'bg-yellow-100 text-yellow-600', low: 'bg-green-100 text-green-600' };
                return <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${colors[info.getValue()] || 'bg-gray-100'}`}>{info.getValue()}</span>;
            }
        },
        { header: 'Status', accessorKey: 'status', cell: info => <span className="capitalize text-sm font-bold text-[#362765]">{info.getValue().replace('_', ' ')}</span> }
    ], []);

    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({ 
        data: tasks, 
        columns, 
        state: { sorting },
        onSortingChange: setSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel()
    });

    const getRowClassName = (row) => {
        if (row.original.status === 'done') return 'bg-white';
        const daysLeft = dayjs(row.original.due_date).startOf('day').diff(dayjs().startOf('day'), 'day');
        if (daysLeft < 0) return 'bg-pink-50/50 border-l-4 border-pink-500'; 
        if (daysLeft <= 2) return 'bg-yellow-50/50 border-l-4 border-yellow-400';
        return 'bg-white';
    };

    return (
        <div className="max-w-7xl mx-auto space-y-4 md:space-y-6">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
                <h1 className="text-xl md:text-2xl font-bold text-gray-800">Manajemen Tugas</h1>
                {isManager && (
                    <button onClick={() => setShowForm(!showForm)} className="flex justify-center items-center gap-2 bg-[#362765] text-white font-bold py-3 px-5 md:py-2.5 rounded-xl shadow-md text-sm w-full sm:w-auto">
                        {showForm ? 'Batal' : <><Plus size={18} /> Buat Task Baru</>}
                    </button>
                )}
            </div>

            {isManager && showForm && (
                <TaskForm 
                    onSuccess={() => { setShowForm(false); fetchTasks(); }} 
                    onCancel={() => setShowForm(false)} 
                />
            )}

            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                        <input type="text" placeholder="Cari..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="w-full pl-9 pr-4 py-3 sm:py-2.5 bg-[#f0f4fd] rounded-xl outline-none text-sm" />
                    </div>
                    <select value={filterStatus} onChange={e => { setFilterStatus(e.target.value); setPage(1); }} className="bg-[#f0f4fd] rounded-xl px-4 py-3 sm:py-2.5 outline-none text-sm font-medium w-full sm:w-auto">
                        <option value="">Semua Status</option>
                        <option value="todo">To Do</option>
                        <option value="in_progress">In Progress</option>
                        <option value="done">Done</option>
                    </select>
                </div>

                {error ? <div className="p-6"><ErrorState message={error} onRetry={() => fetchTasks()} /></div> : 
                 isLoading ? <TableSkeleton /> : 
                 tasks.length === 0 ? (
                    <EmptyState 
                        title="Belum ada Task" 
                        message={isManager ? "Tim Anda belum memiliki tugas. Buat satu untuk memulai." : "Belum ada tugas yang ditugaskan kepada Anda."}
                        action={isManager && <button onClick={() => setShowForm(true)} className="flex items-center gap-2 px-5 py-2.5 bg-blue-50 text-blue-600 rounded-xl font-bold hover:bg-blue-100 transition"><PlusCircle size={18}/> Buat Task Pertamamu</button>}
                    />
                 ) : (
                    <>
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-left text-sm whitespace-nowrap">
                                <thead className="text-gray-400 text-xs uppercase font-bold border-b border-gray-100 bg-gray-50/50">
                                    {table.getHeaderGroups().map(hg => (
                                        <tr key={hg.id}>
                                            {hg.headers.map(h => (
                                                <th 
                                                    key={h.id} 
                                                    onClick={h.column.getToggleSortingHandler()} 
                                                    className={`px-6 py-4 select-none ${h.column.getCanSort() ? 'cursor-pointer hover:bg-gray-100 transition-colors' : ''}`}
                                                >
                                                    <div className="flex items-center gap-2">
                                                        {flexRender(h.column.columnDef.header, h.getContext())}
                                                        {{
                                                            asc: <ArrowUp size={14} className="text-[#362765]" />,
                                                            desc: <ArrowDown size={14} className="text-[#362765]" />,
                                                        }[h.column.getIsSorted()] ?? (
                                                            h.column.getCanSort() ? <ArrowUpDown size={12} className="text-gray-300" /> : null
                                                        )}
                                                    </div>
                                                </th>
                                            ))}
                                        </tr>
                                    ))}
                                </thead>
                                <tbody className="divide-y divide-gray-50">
                                    {table.getRowModel().rows.map(row => (
                                        <tr key={row.id} className={getRowClassName(row)}>
                                            {row.getVisibleCells().map(cell => <td key={cell.id} className="px-6 py-4">{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="md:hidden flex flex-col divide-y divide-gray-100">
                            {table.getRowModel().rows.map(row => {
                                const t = row.original;
                                return (
                                    <Link to={`/tasks/${t.id}`} key={t.id} className={`p-4 block ${t.status === 'done' ? 'bg-white' : dayjs(t.due_date).isBefore(dayjs()) ? 'bg-pink-50' : 'bg-white'}`}>
                                        <div className="flex justify-between items-start mb-2">
                                            <h4 className="font-bold text-gray-800 text-base">{t.title}</h4>
                                            <span className={`text-[10px] font-bold px-2 py-1 rounded-md uppercase ${t.status==='done' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>{t.status.replace('_',' ')}</span>
                                        </div>
                                        <div className="flex justify-between items-center text-xs text-gray-500 mt-3">
                                            <span className="flex items-center gap-1"><Calendar size={12} /> {dayjs(t.due_date).format('DD MMM')}</span>
                                            <span className="font-medium text-[#362765]">{t.assignee_names || 'Unassigned'}</span>
                                        </div>
                                    </Link>
                                );
                            })}
                        </div>
                    </>
                 )}
                
                <div className="p-4 flex justify-between items-center text-sm font-medium text-gray-500 border-t border-gray-100">
                    <p>Page {page}</p>
                    <div className="flex gap-2">
                        <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="px-4 py-2 bg-[#f0f4fd] rounded-lg disabled:opacity-50 hover:bg-gray-200 transition-colors">Prev</button>
                        <button onClick={() => setPage(p => p + 1)} disabled={tasks.length < limit} className="px-4 py-2 bg-[#f0f4fd] rounded-lg disabled:opacity-50 hover:bg-gray-200 transition-colors">Next</button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Tasks;