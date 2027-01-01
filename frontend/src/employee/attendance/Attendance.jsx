import ClockOutWorkReport from "./components/ClockOutWorkReport";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import { useAuth } from "@/core/auth/useAuth";
import { PERMISSIONS, hasPermission } from "@/core/authorization/permissions";

import { getOrganizationDate } from "@/employee/holidays/holidayDates";
import { useAttendanceHistory } from "@/employee/attendance/hooks/useAttendanceHistory";
import { useTodayAttendance } from "@/employee/attendance/hooks/useTodayAttendance";

import { useCalendarTasks } from "@/employee/attendance/hooks/useCalendarTasks";

import { buildMonth } from "@/employee/attendance/utils/calendar";

import {
  AttendanceCalendar,
  AttendanceSummary,
  DayDetails,
  CalendarTasks,
  ClockControls,
  UpcomingHolidays,
} from "@/employee/attendance/components/attendanceComponent.index";

export default function Attendance() {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (
    isLoading ||
    !isAuthenticated ||
    !user?.id ||
    !hasPermission(user, PERMISSIONS.ATTENDANCE_READ_OWN)
  )
    return null;
  const canCreate = hasPermission(user, PERMISSIONS.ATTENDANCE_CREATE_OWN);
  return (
    <EmployeeAttendance
      user={user}
      key={user.id + ":" + user.permissions.join()}
      canCreate={canCreate}
    />
  );
}

function EmployeeAttendance({ canCreate, user }) {
  const [initialDate] = useState(getOrganizationDate);
  const history = useAttendanceHistory();
  const clock = useTodayAttendance(canCreate, history.refresh, user);
  const today = clock.data?.date ?? history.data?.today ?? initialDate;
  const selected = history.selected ?? today;
  const { tasksByDate, updateTasks } = useCalendarTasks(today);
  const calendar = history.data?.calendar ?? [];
  const day = calendar.find((entry) => entry.date === selected);

  return (
    <div className="mx-auto space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            Attendance &amp; Monthly Calendar
          </h1>
          <p className="text-sm text-text-secondary">
            Track daily attendance, review monthly hours, and check holidays.
          </p>
        </div>

        <Link
          to="/employee/dashboard"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-all duration-200 border cursor-pointer rounded-xl bg-surface border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
        >
          <ArrowLeft size={16} />
          <span>Back to Dashboard</span>
        </Link>
      </div>

      <ClockOutWorkReport clock={clock} />
      <AttendanceSummary stats={history.data?.statistics} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <AttendanceCalendar
          calendarDays={buildMonth(calendar)}
          loading={history.loading}
          error={history.error}
          retry={() => history.refresh()}
          selectedIso={selected}
          tasksByDate={tasksByDate}
          onSelect={history.select}
          today={today}
        />
        <div className="min-w-0 space-y-6 lg:col-span-4">
          <DayDetails day={day} selected={selected}>
            <ClockControls clock={clock} />
            <CalendarTasks
              key={selected}
              date={selected}
              tasks={tasksByDate[selected] ?? []}
              onChange={(tasks) => updateTasks(selected, tasks)}
            />
          </DayDetails>
          <UpcomingHolidays
            calendar={calendar}
            available={Boolean(history.data)}
            onSelect={history.select}
          />
        </div>
      </div>
    </div>
  );
}
