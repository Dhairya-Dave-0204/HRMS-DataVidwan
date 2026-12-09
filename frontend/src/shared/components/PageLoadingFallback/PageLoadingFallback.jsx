function PageLoadingFallback() {
  return (
    <div className="flex items-center justify-center min-h-screen bg-background">
      <div className="flex flex-col items-center">
        <div className="relative flex items-center justify-center h-14 w-14">
          <div className="absolute inset-0 animate-pulse rounded-2xl bg-primary/10" />

          <div className="absolute w-10 h-10 border-2 rounded-full border-primary/20" />

          <div className="absolute w-10 h-10 border-2 border-transparent rounded-full animate-spin border-r-primary border-t-primary" />

          <div className="relative flex items-center justify-center rounded-lg h-7 w-7 bg-primary/10">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-primary" />
          </div>
        </div>

        <p className="mt-4 text-sm font-medium text-text-primary">
          Loading workspace
        </p>

        <p className="mt-1 text-xs text-text-secondary">
          Preparing your HRMS workspace
        </p>
      </div>
    </div>
  );
}

export default PageLoadingFallback;
