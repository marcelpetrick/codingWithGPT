//! A fixed-size thread pool with tickets and a bounded queue.
//!
//! - `Pool::new(workers, capacity)` starts `workers` threads. At most `capacity` jobs wait in the
//!   queue (jobs that run do not count). Both must be at least 1, else `new` panics.
//! - Jobs run in parallel: a worker must not hold any lock while it runs a job.
//! - `submit` blocks while the queue is full. `try_submit` never blocks; on a full queue it returns
//!   `SubmitError::Full(job)` and gives the job back. After `shutdown_now`, both return
//!   `SubmitError::ShutDown(job)`.
//! - `Ticket::wait` blocks until the job ends: `Ok(value)`, `Err(JobError::Panicked)` if the job
//!   panicked, `Err(JobError::Cancelled)` if the job was discarded before it ran.
//! - A job that panics must not stop its worker: the pool keeps all its workers.
//! - `shutdown_now` discards the jobs that wait (their tickets give `Cancelled`), lets the running
//!   jobs finish, and returns when all workers have stopped.
//! - Dropping the pool runs every job that waits, then stops and joins all workers. It must not
//!   deadlock, also when tickets are still alive or `shutdown_now` was called before.
//! - `queued` returns the number of jobs that wait (not the running ones).
//! - `Pool` is `Send + Sync`: several threads may submit to one pool.

use std::collections::VecDeque;
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::sync::mpsc::{channel, Receiver};
use std::sync::{Arc, Condvar, Mutex};
use std::thread::JoinHandle;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum JobError {
    Panicked,
    Cancelled,
}

pub enum SubmitError<F> {
    Full(F),
    ShutDown(F),
}

impl<F> std::fmt::Debug for SubmitError<F> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            SubmitError::Full(_) => write!(f, "Full(..)"),
            SubmitError::ShutDown(_) => write!(f, "ShutDown(..)"),
        }
    }
}

/// The result of one submitted job.
pub struct Ticket<T> {
    rx: Receiver<Result<T, JobError>>,
}

impl<T> Ticket<T> {
    /// Blocks until the job has ended or was discarded.
    pub fn wait(self) -> Result<T, JobError> {
        self.rx.recv().unwrap_or(Err(JobError::Cancelled))
    }
}

type Job = Box<dyn FnOnce() + Send + 'static>;

struct State {
    queue: VecDeque<Job>,
    draining: bool,
    closed: bool,
}

struct Shared {
    state: Mutex<State>,
    not_empty: Condvar,
    not_full: Condvar,
    capacity: usize,
}

pub struct Pool {
    shared: Arc<Shared>,
    workers: Mutex<Vec<JoinHandle<()>>>,
}

fn worker(shared: Arc<Shared>) {
    loop {
        let job = {
            let mut st = shared.state.lock().unwrap();
            loop {
                if let Some(job) = st.queue.pop_front() {
                    shared.not_full.notify_one();
                    break job;
                }
                if st.draining || st.closed {
                    return;
                }
                st = shared.not_empty.wait(st).unwrap();
            }
        };
        job();
    }
}

impl Pool {
    pub fn new(workers: usize, capacity: usize) -> Pool {
        assert!(workers >= 1 && capacity >= 1, "workers and capacity must be at least 1");
        let shared = Arc::new(Shared {
            state: Mutex::new(State { queue: VecDeque::new(), draining: false, closed: false }),
            not_empty: Condvar::new(),
            not_full: Condvar::new(),
            capacity,
        });
        let handles = (0..workers)
            .map(|_| {
                let s = Arc::clone(&shared);
                std::thread::spawn(move || worker(s))
            })
            .collect();
        Pool { shared, workers: Mutex::new(handles) }
    }

    fn wrap<T, F>(job: F) -> (Job, Ticket<T>)
    where
        F: FnOnce() -> T + Send + 'static,
        T: Send + 'static,
    {
        let (tx, rx) = channel();
        let job: Job = Box::new(move || {
            let r = catch_unwind(AssertUnwindSafe(job)).map_err(|_| JobError::Panicked);
            let _ = tx.send(r);
        });
        (job, Ticket { rx })
    }

    /// Queues a job; blocks while the queue is full.
    pub fn submit<T, F>(&self, job: F) -> Result<Ticket<T>, SubmitError<F>>
    where
        F: FnOnce() -> T + Send + 'static,
        T: Send + 'static,
    {
        let mut st = self.shared.state.lock().unwrap();
        while st.queue.len() >= self.shared.capacity && !st.closed {
            st = self.shared.not_full.wait(st).unwrap();
        }
        if st.closed {
            return Err(SubmitError::ShutDown(job));
        }
        let (j, t) = Self::wrap(job);
        st.queue.push_back(j);
        self.shared.not_empty.notify_one();
        Ok(t)
    }

    /// Queues a job if there is room; never blocks.
    pub fn try_submit<T, F>(&self, job: F) -> Result<Ticket<T>, SubmitError<F>>
    where
        F: FnOnce() -> T + Send + 'static,
        T: Send + 'static,
    {
        let mut st = self.shared.state.lock().unwrap();
        if st.closed {
            return Err(SubmitError::ShutDown(job));
        }
        if st.queue.len() >= self.shared.capacity {
            return Err(SubmitError::Full(job));
        }
        let (j, t) = Self::wrap(job);
        st.queue.push_back(j);
        self.shared.not_empty.notify_one();
        Ok(t)
    }

    /// The number of jobs that wait.
    pub fn queued(&self) -> usize {
        self.shared.state.lock().unwrap().queue.len()
    }

    /// Discards the waiting jobs, lets the running jobs finish, and joins all workers.
    pub fn shutdown_now(&self) {
        let dropped: Vec<Job> = {
            let mut st = self.shared.state.lock().unwrap();
            st.closed = true;
            st.queue.drain(..).collect()
        };
        drop(dropped);
        self.shared.not_empty.notify_all();
        self.shared.not_full.notify_all();
        self.join();
    }

    fn join(&self) {
        let handles: Vec<_> = self.workers.lock().unwrap().drain(..).collect();
        for h in handles {
            let _ = h.join();
        }
    }
}

impl Drop for Pool {
    fn drop(&mut self) {
        self.shared.state.lock().unwrap().draining = true;
        self.shared.not_empty.notify_all();
        self.join();
    }
}
