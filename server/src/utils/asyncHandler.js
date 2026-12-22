/**
 * Wraps async Express 4 route handlers so rejected promises reach errorHandler().
 * (Express 5 handles this natively; Express 4 requires explicit forwarding.)
 */
export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
