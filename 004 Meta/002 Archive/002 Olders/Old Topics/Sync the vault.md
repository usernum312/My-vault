---
banner: https://cdn.prod.website-files.com/603337453431865da8887550/60334c6df6e0cd2b97016787_SYNC-TECH-RED-p-500.png
cssclasses:
  - card
  - invert-banner
icon: sync-small
aliases:
  - Termux  Sync the vault
  - Termux commands sync
link pages:
  - "[[Termux commands Ai]]"
  - "[[Termux commands Pomo]]"
Main Categories:
  - Programing
Categories:
  - "[[Terminal|Terminal]]"
  - "[[Technical Doc's|Technical Doc's]]"
---
##### Sync
```bash
proot-distro login ubuntu
cd shared/obsidian/My-vault
sync


```
Current repo: https://github.com/usernum312/My-vault/
##### Tips
- for avoid issues use`git pull origin main --rebase`
- for support arabic language `git config --global core.quotepath false`
- For delete cache data just write `git rm --cached filepath`
- when i have issues with update <!-- example: error: failed to push some refs --> use`git push --force origin main`
- if you want to return from commit use `git reset --soft origin/main or id` after that's `git push origin main --force`
- if you want to return from commit in GitHub and your local files use `git reset --hard id after that git push origin main --force`
- if you want to see everything will to update use `git status`
- When Git says `no upstream branch`, set  your local branch to GitHub using: `git push --set-upstream origin main`.
- for save the folder and the repo with ignore the local updates use `git ls-files <folder-name> | xargs git update-index --skip-worktree` 
	- for redo replace `skip-worktree` by `--no-skip-worktree`
###### Notes
- `origin` is shortcut: for the base github repo url `https://github.com/repo-owner-name/selected-repo/`
###### Full repository reset 
```shell
# 1. Create a temporary orphan branch (has no history)
git checkout --orphan latest_branch

# 2. Add all current files to this new branch
git add -A

# 3. Create the new starting commit
git commit -am "Initial commit"

# 4. Delete the old main branch (replace 'main' with 'master' if needed)
git branch -D main

# 5. Rename the current temporary branch to 'main'
git branch -m main

# 6. Force update your GitHub repository
git push -f origin main


```
###### add others repository

Just you need to link the folder by the repo
1. Create **empty** repo in the GitHub
2. Set up in the terminal
```shell
# 1. Move to the repo folder in your device
cd /path/to/your/second-project

# 2. Make the folder GitHub project
git init

# 3. Used in the main branch
git branch -M main

# 4. The most important step: link your folder by GitHub repo
git remote add origin git@github.com:usernum312/my-second-repo.git

#if-you-don't-use-ssh: git remote add origin https://github.com/USERNAME/my-second-repo.git
```
Now, just initialize the folder
```shell
git add .
git commit -m "Initial Commit"
git push -u origin main
```