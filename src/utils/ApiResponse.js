export function sendSuccess(data, message = 'Success') {
  return {
    success: true,
    message,
    data,
  };
}
