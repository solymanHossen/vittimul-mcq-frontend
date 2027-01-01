# Student dashboard

The student dashboard uses a compact layout with bold headings, prominent values and short labels. Cards use tighter padding and spacing, a smaller goal ring beside its statistics, and shorter chart and action rows. Main controls retain at least 44px touch targets. Practice offers All topics or Weak topics, a 5/10/25-question selector, and one primary launch button. Customize supports a specific topic and 5/10/15/25 questions. Focus topics show real names and accuracy, with targeted practice. Continue Learning resumes an unfinished exam or opens study materials; Spaced Review shows the current due count.

The daily goal ring uses the dashboard’s current Dhaka day. Goals persist locally and update immediately. Best scores and attempt accuracy exclude unfinished exams. Missing data is shown as unavailable rather than as completed work.

All four dashboard queries refresh every 60 seconds while the page is active, on mount, and on window focus when stale. The manual refresh button and error Retry refresh all queries. Practice creation has a duplicate-request guard and visible loading/error feedback. Customization remains open with its selections after a failed launch.

Daily Output supports metric/range selection, day inspection and Arrow/Home/End navigation. Longer charts scroll inside their panel and keep the selected day visible. Leaderboard/recent activity remain interactive. The header track selector filters leaderboard data; mixed practice remains global unless a topic is selected.

Layouts support mobile, desktop, light/dark themes, reduced motion and keyboard focus. Existing API contracts remain in use. Changes are local to dashboard components; no commit or push is part of this work.
