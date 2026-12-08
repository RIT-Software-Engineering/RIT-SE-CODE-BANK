import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Dropdown } from "react-bootstrap";
import { Bell, X } from "lucide-react";
import { CMTJsonFetch } from "../utils/api";
import { useAuth } from "../contexts/AuthContext.jsx";
import { hasAnyRole, INSTRUCTOR_ROLES } from "../utils/roles.js";
import { NOTIFICATIONS_CHANGED, formatTime } from "./PendingNotification.jsx";

const REFRESH_MS = 30000;
const LIST_LIMIT = 50;

const seenKey = user => `cmt-notices-last-seen:${user?.email}`;
function readLastSeen(user) {
    try{
        return localStorage.getItem(seenKey(user));
    }catch{
        return null;
    }
}

function saveLastSeen(user, value) {
    try{
        localStorage.setItem(seenKey(user), value);
    }catch{}
}

export default function NoticeBell() {
    const { user } = useAuth();
    const enabled = hasAnyRole(user, INSTRUCTOR_ROLES);
    const navigate = useNavigate();
    const [notices, setNotices] = useState([]);
    const [open, setOpen] = useState(false);
    const [lastSeen, setLastSeen] = useState(() => readLastSeen(user));

    const load = useCallback(() => {
        if (!enabled) return Promise.resolve();
        return CMTJsonFetch("GET", `/in-app-notices?limit=${LIST_LIMIT}`)
            .then(json => setNotices(json.notices ?? []))
            .catch(() => {});
    }, [enabled]);

    useEffect(() => {
        load();
        const timer = setInterval(load, REFRESH_MS);
        window.addEventListener(NOTIFICATIONS_CHANGED, load);
        return () => {
            clearInterval(timer);
            window.removeEventListener(NOTIFICATIONS_CHANGED, load);
        };
    }, [load]);

    const newest = notices[0]?.createdAt ?? null;
    useEffect(() => {
        if (!open || !newest) return;
        saveLastSeen(user, newest);
        setLastSeen(newest);
    }, [open, newest, user]);

    const hasNew = !open && notices.some(notice => !notice.readAt && (!lastSeen || new Date(notice.createdAt) > new Date(lastSeen)));

    async function openNotice(notice) {
        setOpen(false);
        if (notice.link){
            navigate(`/${notice.link}`);
        }
        if (notice.readAt) return;
        await CMTJsonFetch("PATCH", `/in-app-notices/${notice.id}/read`).catch(() => {});
        load();
    }

    async function hideNotice(event, notice) {
        event.stopPropagation();
        await CMTJsonFetch("PATCH", `/in-app-notices/${notice.id}/hide`).catch(() => {});
        load();
    }

    return (
        <div className="gap-1 px-2 py-1 flex items-center rounded-lg bg-white bg-opacity-10 text-white"
             style={{ border: "1px solid rgba(255, 255, 255, 0.2)" }}>
            <Dropdown show={open} onToggle={setOpen} align="end">
                <Dropdown.Toggle variant="link" aria-label="Notices" className="px-2 d-flex align-items-center gap-1 text-white">
                    <span className="relative inline-flex">
                        <Bell size={18} />
                        {hasNew && (
                            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500"
                                aria-label="New notices" />
                        )}
                    </span>
                </Dropdown.Toggle>

                <Dropdown.Menu style={{ width: 360, maxHeight: 420, overflowY: "auto" }}>
                    {notices.length === 0 && (
                        <div className="px-3 py-2 text-sm text-gray-500">
                            {enabled ? "No notices yet." : "Notices aren't available for your account yet."}
                        </div>
                    )}
                    {notices.map(notice => (
                        <Dropdown.Item key={notice.id} as="div" onClick={() => openNotice(notice)}
                                       className={`!flex !max-w-prose gap-2 cursor-pointer !border-l-4 whitespace-normal
                                           ${notice.readAt ? "!border-transparent !text-gray-600" : "!border-[#f97316] !bg-orange-50 !font-semibold"}`}>
                            <div className="flex-1">
                                <div className="text-xs font-normal text-gray-500">{formatTime(notice.createdAt)}</div>
                                <div className="text-sm text-wrap">{notice.message}</div>
                            </div>
                            <button type="button" aria-label="Hide notice" title="Hide" className="border-0 bg-transparent p-1 text-gray-400 hover:text-gray-700"
                                    onClick={event => hideNotice(event, notice)}>
                                <X size={14} />
                            </button>
                        </Dropdown.Item>
                    ))}
                </Dropdown.Menu>
            </Dropdown>
        </div>
    );
}