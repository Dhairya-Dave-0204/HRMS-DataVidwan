import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  PartyPopper,
  Search,
} from "lucide-react";

const YEAR_HOLIDAYS_2026 = [
  {
    id: "h-01",
    name: "New Year's Day",
    date: "Jan 01, 2026",
    day: "Thursday",
    month: "January",
    type: "National Holiday",
    status: "Completed",
  },
  {
    id: "h-02",
    name: "Makar Sankranti / Pongal",
    date: "Jan 14, 2026",
    day: "Wednesday",
    month: "January",
    type: "Festival",
    status: "Completed",
  },
  {
    id: "h-03",
    name: "Republic Day",
    date: "Jan 26, 2026",
    day: "Monday",
    month: "January",
    type: "National Holiday",
    status: "Completed",
  },
  {
    id: "h-04",
    name: "Maha Shivaratri",
    date: "Feb 15, 2026",
    day: "Sunday",
    month: "February",
    type: "Optional",
    status: "Completed",
  },
  {
    id: "h-05",
    name: "Holi",
    date: "Mar 04, 2026",
    day: "Wednesday",
    month: "March",
    type: "Festival",
    status: "Completed",
  },
  {
    id: "h-06",
    name: "Good Friday",
    date: "Apr 03, 2026",
    day: "Friday",
    month: "April",
    type: "Optional",
    status: "Completed",
  },
  {
    id: "h-07",
    name: "Maharashtra Day / Labour Day",
    date: "May 01, 2026",
    day: "Friday",
    month: "May",
    type: "National Holiday",
    status: "Completed",
  },
  {
    id: "h-08",
    name: "Independence Day",
    date: "Aug 15, 2026",
    day: "Saturday",
    month: "August",
    type: "National Holiday",
    status: "Completed",
  },
  {
    id: "h-09",
    name: "Raksha Bandhan",
    date: "Aug 28, 2026",
    day: "Friday",
    month: "August",
    type: "Festival",
    status: "Completed",
  },
  {
    id: "h-10",
    name: "Ganesh Chaturthi",
    date: "Sep 14, 2026",
    day: "Monday",
    month: "September",
    type: "Festival",
    status: "Completed",
  },
  {
    id: "h-11",
    name: "Gandhi Jayanti",
    date: "Oct 02, 2026",
    day: "Friday",
    month: "October",
    type: "National Holiday",
    status: "Completed",
  },
  {
    id: "h-12",
    name: "Dussehra",
    date: "Oct 20, 2026",
    day: "Tuesday",
    month: "October",
    type: "Festival",
    status: "Completed",
  },
  {
    id: "h-13",
    name: "Diwali",
    date: "Nov 08, 2026",
    day: "Sunday",
    month: "November",
    type: "Festival",
    status: "Completed",
  },
  {
    id: "h-14",
    name: "Guru Nanak Jayanti",
    date: "Nov 24, 2026",
    day: "Tuesday",
    month: "November",
    type: "Optional",
    status: "Completed",
  },
  {
    id: "h-15",
    name: "Christmas Day",
    date: "Dec 25, 2026",
    day: "Friday",
    month: "December",
    type: "National Holiday",
    status: "Upcoming",
  },
  {
    id: "h-16",
    name: "Year-End Company Off",
    date: "Dec 31, 2026",
    day: "Thursday",
    month: "December",
    type: "Optional",
    status: "Upcoming",
  },
];

const TYPE_FILTERS = ["All", "National Holiday", "Festival", "Optional"];

const TYPE_BADGE_STYLES = {
  "National Holiday": "bg-primary/10 text-primary",
  Festival: "bg-accent-background text-secondary",
  Optional: "bg-info/15 text-info",
};

export default function Holidays() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState("All");

  const filteredHolidays = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return YEAR_HOLIDAYS_2026.filter((holiday) => {
      const matchesType =
        selectedType === "All" || holiday.type === selectedType;

      if (!matchesType) return false;
      if (!q) return true;

      return (
        holiday.name.toLowerCase().includes(q) ||
        holiday.month.toLowerCase().includes(q) ||
        holiday.date.toLowerCase().includes(q) ||
        holiday.day.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, selectedType]);

  const upcomingCount = YEAR_HOLIDAYS_2026.filter(
    (h) => h.status === "Upcoming",
  ).length;
  const completedCount = YEAR_HOLIDAYS_2026.length - upcomingCount;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            2026 Annual Holiday Calendar
          </h1>
          <p className="text-sm text-text-secondary">
            Complete list of all {YEAR_HOLIDAYS_2026.length} company holidays for
            the year 2026.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/employee/dashboard")}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-all duration-200 border rounded-xl cursor-pointer bg-surface border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
        >
          <ArrowLeft size={16} />
          <span>Back to Dashboard</span>
        </button>
      </div>

      {/* Year Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Total Holidays (2026)
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">
              {YEAR_HOLIDAYS_2026.length}
            </p>
          </div>
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-accent-background text-secondary">
            <Calendar size={21} />
          </div>
        </div>

        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Remaining Upcoming
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">
              {upcomingCount}
            </p>
          </div>
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-warning/15 text-warning">
            <PartyPopper size={21} />
          </div>
        </div>

        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Completed This Year
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">
              {completedCount}
            </p>
          </div>
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-success/15 text-success">
            <CheckCircle2 size={21} />
          </div>
        </div>
      </div>

      {/* Filters & Full-Year Holiday Table */}
      <section className="p-5 border shadow-sm rounded-2xl bg-card border-border space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-sm">
            <Search
              size={16}
              className="absolute -translate-y-1/2 left-3.5 top-1/2 text-text-muted"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search holiday, month, or day..."
              className="w-full py-2.5 pl-10 pr-4 text-sm border rounded-xl outline-none bg-background border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {TYPE_FILTERS.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedType(type)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full border transition-all duration-200 cursor-pointer ${
                  selectedType === type
                    ? "bg-secondary text-white border-secondary shadow-sm"
                    : "bg-background text-text-secondary border-border hover:border-secondary/60"
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto border rounded-xl border-border">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b bg-background border-border text-xs font-semibold uppercase tracking-wider text-text-secondary">
                <th className="px-4 py-3.5">Date</th>
                <th className="px-4 py-3.5">Holiday</th>
                <th className="px-4 py-3.5">Day</th>
                <th className="px-4 py-3.5">Category</th>
                <th className="px-4 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredHolidays.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-10 text-center text-text-secondary"
                  >
                    No holidays found matching your filter.
                  </td>
                </tr>
              ) : (
                filteredHolidays.map((holiday) => (
                  <tr
                    key={holiday.id}
                    className={`transition-colors hover:bg-background/70 ${
                      holiday.status === "Upcoming"
                        ? "bg-accent-background/35"
                        : ""
                    }`}
                  >
                    <td className="px-4 py-3.5 font-semibold whitespace-nowrap text-text-primary">
                      {holiday.date}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-text-primary">
                      {holiday.name}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-text-secondary">
                      {holiday.day}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-1 text-xs font-semibold rounded-lg ${
                          TYPE_BADGE_STYLES[holiday.type] ||
                          "bg-background text-text-secondary"
                        }`}
                      >
                        {holiday.type}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full ${
                          holiday.status === "Upcoming"
                            ? "bg-warning/15 text-warning"
                            : "bg-success/15 text-success"
                        }`}
                      >
                        {holiday.status === "Upcoming" ? (
                          <Clock size={12} />
                        ) : (
                          <CheckCircle2 size={12} />
                        )}
                        {holiday.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <p className="text-xs text-text-muted">
          Showing {filteredHolidays.length} of {YEAR_HOLIDAYS_2026.length}{" "}
          holidays in 2026.
        </p>
      </section>
    </div>
  );
}
