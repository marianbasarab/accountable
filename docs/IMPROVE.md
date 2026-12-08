# Improve the harness

Run this at Deploy, after the review fixes and before the merge. If the review's Important findings aren't fixed yet, say so first: their fixes can add to what went wrong.

1. Look at what went wrong on this change: the review's findings, problems `docs/STATUS.md` notes as found but not fixed, what the person corrected in the conversation, and what the checks caught, on your machine or theirs.
2. For a mistake that has happened twice, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead. To tell whether it has happened before, compare with the watch list below and with earlier changes' review notes in `docs/STATUS.md`. Add a mistake seen once to the watch list, and take one off when it becomes a rule or check.
3. Remove anything out of date, in these files and in `docs/STATUS.md`.
4. Record in the change's section of `docs/STATUS.md` what was found and what changed.
5. Improve this file, so that the next round makes a better change. Keep this as the last step.

## Watch list

Mistakes seen once, with the change they were seen on.

- **The plan's checks by hand were skipped** (dark-mode). The work was still reported done, with the gap noted in `docs/STATUS.md`.
- **A substring assertion hid a wrong value** (dark-mode). `toContainText('Robotics')` passed on a name saved as "Zephyr RoboticsRobotics", so the bug only showed at a later step.
- **Focus moved by an effect after the dialog was painted** (dark-mode). A form's `useEffect` focused its first field after Playwright had started filling another one, so the test failed only sometimes.
