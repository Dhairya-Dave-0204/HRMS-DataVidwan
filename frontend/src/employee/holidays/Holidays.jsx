import { useEffect, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

import { useAuth } from "@/core/auth/useAuth";
import { hasPermission, PERMISSIONS } from "@/core/authorization/permissions";
import { getHolidays } from "@/employee/holidays/services/holidayService";
import {
  getOrganizationDate,
  presentHoliday,
} from "@/employee/holidays/holidayDates";

import {
  HolidaySummary,
  HolidayTable,
} from "@/employee/holidays/components/holidayComponent.index";

export default function Holidays() {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (
    isLoading ||
    !isAuthenticated ||
    !hasPermission(user, PERMISSIONS.HOLIDAY_READ_ALL)
  ) {
    return null;
  }
  return <Calendar key={user.id} />;
}

function Calendar() {
  const [today, setToday] = useState(getOrganizationDate);
  const [selectedYear, setSelectedYear] = useState(null);
  const year = selectedYear ?? Number(today.slice(0, 4));

  useEffect(() => {
    // Kolkata midnight is 18:30 UTC on the previous calendar day.
    const nextMidnight = Date.parse(today + "T18:30:00Z");
    const update = () => setToday(getOrganizationDate());
    const timer = setTimeout(update, Math.max(0, nextMidnight - Date.now()));
    window.addEventListener("focus", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", update);
    };
  }, [today]);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            {year} Annual Holiday Calendar
          </h1>
          <p className="text-sm text-text-secondary">
            Company holidays for {year}.
          </p>
        </div>

        <div
          role="group"
          aria-label="Calendar year"
          className="inline-flex items-center border rounded-xl bg-surface border-border"
        >
          <button
            type="button"
            aria-label="Previous year"
            disabled={year <= 1000}
            onClick={() => setSelectedYear(year - 1)}
            className="p-3 text-primary hover:text-secondary disabled:opacity-40"
          >
            <ChevronLeft size={16} />
          </button>
          <span
            aria-live="polite"
            className="text-sm font-semibold text-text-primary"
          >
            {year}
          </span>
          <button
            type="button"
            aria-label="Next year"
            disabled={year >= 9999}
            onClick={() => setSelectedYear(year + 1)}
            className="p-3 text-primary hover:text-secondary disabled:opacity-40"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <Link
          to="/employee/dashboard"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-all duration-200 border cursor-pointer rounded-xl bg-surface border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
        >
          <ArrowLeft size={16} />
          <span>Back to Dashboard</span>
        </Link>
      </div>

      <AnnualCalendar key={year} year={year} today={today} />
    </div>
  );
}

function AnnualCalendar({ year, today }) {
  const [records, setRecords] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    getHolidays(year, { signal })
      .then((data) => {
        if (signal.aborted) return;
        if (data?.year !== year || !Array.isArray(data.holidays)) {
          throw new Error("Unexpected calendar response.");
        }
        setRecords(data.holidays);
      })
      .catch((error) => {
        if (!signal.aborted)
          setError(error.response?.status === 403 ? "denied" : "failed");
      });
    return () => controller.abort();
  }, [year, attempt]);

  if (error) {
    return (
      <div
        role="alert"
        className="p-6 border rounded-2xl bg-card border-border text-text-secondary"
      >
        {error === "denied" ? (
          "You do not have permission to view holidays."
        ) : (
          <>
            <p>Unable to load holidays for {year}. Please try again.</p>
            <button
              type="button"
              className="mt-3 font-semibold text-primary"
              onClick={() => {
                setError(null);
                setAttempt((value) => value + 1);
              }}
            >
              Retry
            </button>
          </>
        )}
      </div>
    );
  }

  if (!records) {
    return (
      <p role="status" className="py-8 text-center text-text-secondary">
        Loading holidays for {year}...
      </p>
    );
  }

  const holidays = records.map((holiday) => presentHoliday(holiday, today));
  return (
    <>
      <HolidaySummary holidays={holidays} year={year} />
      {holidays.length ? (
        <HolidayTable holidays={holidays} year={year} />
      ) : (
        <p role="status" className="py-8 text-center text-text-secondary">
          No holidays have been added for {year}.
        </p>
      )}
    </>
  );
}
