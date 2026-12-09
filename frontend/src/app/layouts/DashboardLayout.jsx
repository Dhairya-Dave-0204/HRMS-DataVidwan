import { Outlet } from "react-router-dom";

function DashboardLayout() {
  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar will go here */}

      <div className="flex flex-col flex-1 min-w-0">
        {/* Header will go here */}

        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default DashboardLayout;
