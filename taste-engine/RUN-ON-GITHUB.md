# Run the capture on GitHub (free, about 15–25 minutes)

GitHub Actions gives you free cloud machines. The workflow in `.github/workflows/capture.yml`
splits the 652 sites across **20 machines running at the same time**, then merges everything
into one taste library.

## 1. Create the repository (5 minutes)

1. Sign in at github.com (create a free account if needed).
2. Click **+ → New repository**. Name it `taste-engine`.
   - **Public** is simplest: Actions minutes and storage are free with no limits that matter here.
   - **Private** also works, but free accounts get 2,000 Actions minutes and **500 MB of artifact
     storage** a month. The full output with screenshots is ~1 GB, so on a private repo run in
     **fast mode** (no mobile screenshots) and download/delete artifacts after each run.
3. Click **Create repository**.

## 2. Upload the files

On the new repository page click **uploading an existing file**, then drag in the **contents** of
the unzipped `taste-engine` folder: `extractor`, `README.md`, `RUN-ON-GITHUB.md`, `.gitignore`.
Click **Commit changes**.

The `.github` folder is often hidden and skipped by drag and drop, so add the workflow by hand:

1. Click **Add file → Create new file**.
2. Type the name exactly: `.github/workflows/capture.yml`
3. Open `.github/workflows/capture.yml` from the zip in a text editor, copy everything, paste it.
4. Click **Commit changes**.

## 3. Run it

1. Open the **Actions** tab. If asked, click **I understand my workflows, go ahead and enable them**.
2. Click **Capture taste library** on the left → **Run workflow** → **Run workflow**.
3. You will see 20 `capture` jobs run side by side, then one `library` job.

## 4. Download the results

When the run shows a green tick, open it and scroll to **Artifacts**:

- **library**: the taste library (small). Send this one to Claude.
- **full-output-with-screenshots**: everything, including screenshots, for the vision step.

The run summary also shows how many sites and pieces were captured and how many failed.
Running it again re-captures everything; failed sites usually work on a second run.
