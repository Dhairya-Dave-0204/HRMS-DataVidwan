import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import { useAuth } from "@/core/auth/useAuth";
import { PERMISSIONS, hasPermission } from "@/core/authorization/permissions";

import { getOffsetIsoDate } from "@/utils/date.utils";

import { readWorkLog } from "@/employee/dashboard/utils/dashboard.utils";
import { useCalendarTasks } from "@/employee/attendance/hooks/useCalendarTasks";

import { readLeaveRequests } from "@/employee/leaves/utils/leaveRequests";
import { buildMonth, monthStats } from "@/employee/attendance/utils/calendar";

import {
  AttendanceCalendar,
  AttendanceSummary,
  DayDetails,
  CalendarTasks,
  ClockControls,
  UpcomingHolidays,
} from "@/employee/attendance/components/attendanceComponent.index";

export default function Attendance() {
  const { user } = useAuth();
  const today = getOffsetIsoDate();
  const [selected, setSelected] = useState(today);
  const [workLog, setWorkLog] = useState(() => readWorkLog(today));
  const [leaves] = useState(() => readLeaveRequests(user.id));
  const { tasksByDate, updateTasks } = useCalendarTasks(today);
  const date = new Date(selected + "T00:00:00");
  const days = buildMonth(date, today, workLog, leaves);
  const day = days.find((cell) => cell?.iso === selected);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            Attendance &amp; Monthly Calendar
          </h1>
          <p className="text-sm text-text-secondary">
            Track daily attendance, view approved leaves on the calendar, and
            check upcoming holidays.
          </p>
        </div>

        <Link
          to="/employee/dashboard"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-all duration-200 border rounded-xl cursor-pointer bg-surface border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
        >
          <ArrowLeft size={16} />
          <span>Back to Dashboard</span>
        </Link>
      </div>

      <AttendanceSummary stats={monthStats(days)} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <AttendanceCalendar
          calendarDays={days}
          selectedIso={selected}
          tasksByDate={tasksByDate}
          onSelect={setSelected}
          today={today}
        />
        <div className="space-y-6 lg:col-span-4">
          <DayDetails day={day}>
            {day.isToday &&
              hasPermission(user, PERMISSIONS.ATTENDANCE_CREATE_OWN) && (
                <ClockControls
                  today={today}
                  workLog={workLog}
                  onChange={setWorkLog}
                />
              )}
            <CalendarTasks
              key={selected}
              date={selected}
              tasks={tasksByDate[selected] ?? []}
              onChange={(tasks) => updateTasks(selected, tasks)}
            />
          </DayDetails>
          <UpcomingHolidays today={today} onSelect={setSelected} />
        </div>
      </div>
    </div>
  );
}
