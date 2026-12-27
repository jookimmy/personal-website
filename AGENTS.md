# Agent rules

## Preview every change on web and mobile

For every ask that changes the site, show Joowon screenshots of the result before merging it:

- **Web:** 1200 × 750
- **Mobile:** 375 × 740

Put both in the final message, for each page the change affects. Include a link to the running dev server so they can click around.

## Commit every change and open a PR

- After every change Joowon asks for, commit, push and open a PR against `master` without asking first.
- Keep one PR per thread or workspace. Follow-up changes go onto the same PR as new commits. Update its title and description if the scope changes. If that PR is already merged, start a new branch from the latest `master` and open a new one.
- Merge only after Joowon approves the PR, then squash-merge it yourself. Asking for another change is not approval, and changes made after an approval need a new one.

## Use the `jookimmy` GitHub account

Run every `gh` command in this repo as `jookimmy`, whichever account is active:

```sh
GH_TOKEN=$(gh auth token --user jookimmy) gh pr view
```

Don't run `gh auth switch`, because it changes the account for every other repo on the machine.
