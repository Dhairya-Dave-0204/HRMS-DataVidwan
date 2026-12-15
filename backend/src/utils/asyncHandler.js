const asyncHandler = (requestHandlerFunction) => {
  return (req, res, next) => {
    return Promise.resolve()
      .then(() => requestHandlerFunction(req, res, next))
      .catch(next);
  };
};

export { asyncHandler };
