// Runs the dashboard tests against the built dashboard. The API is mocked inside the tests.
export default {
  testDir: "tests/dashboard",
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:5199" },
  webServer: {
    command: "npm --prefix dashboard run build && npm --prefix dashboard run preview -- --port 5199 --strictPort --host 127.0.0.1",
    url: "http://127.0.0.1:5199",
    reuseExistingServer: true,
    timeout: 120000,
  },
};
