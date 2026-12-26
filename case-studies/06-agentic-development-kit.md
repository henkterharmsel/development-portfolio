# How I use coding agents to build and review software

Personal developer tooling. I built it with Claude and I'm its only user. The
code is private, so this is a written account.

## Why I built it

I started out using AI for individual programming tasks. Before long I was
repeating the same steps on every project: explaining the context, agreeing on a
plan, getting the change made, having it reviewed and running the checks. The
development kit organises those steps, so I can spend my attention on what to
build and whether the result is right.

## How a change goes through it

1. We work out the scope, and I read it before anything gets built.
2. That becomes a plan with small steps, including what has to be tested.
3. One agent implements the plan.
4. Another agent compares the actual diff with the plan. Claude Code can
   implement and Codex review, or the other way around.
5. If the review asks for changes, the work goes back for another round. If it
   still isn't right after that, it's set aside until I've looked at it.
6. Tests, type checks and linting run separately from the review.
7. What goes to production is my responsibility.

Not every change goes through all of this. A small fix doesn't need every step,
and how much I let agents do on their own depends on the project. I don't read
every line either, but for important changes I still go through the code and test
the affected functionality myself.

## Choosing a model and how long it thinks

I treat these as two separate decisions. Adding a field to a form, with the
files and tests already written down, can go to a faster and cheaper model.
Deciding on the shape of an API that two apps depend on needs a stronger model
and more reasoning, because a mistake there ends up in everything built on top.
If a model gets stuck, I'd sooner switch to a more capable one than give it more
time to think.

## A missing report is not a successful run

The kit runs end-to-end tests and should only create a task when a test starts
failing that wasn't failing before. At first, it compared each run with the one
just before it. A review brought up a problem with that:

| Run | Report | What should happen |
| --- | ------ | ------------------ |
| 1 | A fails | A is a known failure |
| 2 | No usable report | Nothing can be concluded |
| 3 | A and B fail | One new task, for B |

Run 2 left nothing to compare run 3 with, so the kit could no longer tell that B
was new. It now compares with the last run that did produce a usable report.

The regression test repeats these three runs and expects exactly one task, for
B. Checking only the number of tasks wouldn't be enough, because one task for A
would pass as well. That's why the test also checks which failure was picked up.

There's a shorter version of this example on
[chaink.it](https://chaink.it/#practical-example).
