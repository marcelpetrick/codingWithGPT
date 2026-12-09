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
    stop: bool,
}

struct Shared {
    state: Mutex<State>,
    not_empty: Condvar,
    capacity: usize,
}

pub struct Pool {
    shared: Arc<Shared>,
    workers: Mutex<Vec<JoinHandle<()>>>,
}

fn worker(shared: Arc<Shared>) {
    let mut st = shared.state.lock().unwrap();
    loop {
        if let Some(job) = st.queue.pop_front() {
            job();
            continue;
        }
        if st.stop {
            return;
        }
        st = shared.not_empty.wait(st).unwrap();
    }
}

impl Pool {
    pub fn new(workers: usize, capacity: usize) -> Pool {
        assert!(workers >= 1 && capacity >= 1, "workers and capacity must be at least 1");
        let shared = Arc::new(Shared {
            state: Mutex::new(State { queue: VecDeque::new(), stop: false }),
            not_empty: Condvar::new(),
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

    /// Queues a job; blocks while the queue is full.
    pub fn submit<T, F>(&self, job: F) -> Result<Ticket<T>, SubmitError<F>>
    where
        F: FnOnce() -> T + Send + 'static,
        T: Send + 'static,
    {
        let (tx, rx) = channel();
        let mut st = self.shared.state.lock().unwrap();
        st.queue.push_back(Box::new(move || {
            let _ = tx.send(Ok(job()));
        }));
        self.shared.not_empty.notify_one();
        Ok(Ticket { rx })
    }

    /// Queues a job if there is room; never blocks.
    pub fn try_submit<T, F>(&self, job: F) -> Result<Ticket<T>, SubmitError<F>>
    where
        F: FnOnce() -> T + Send + 'static,
        T: Send + 'static,
    {
        let _ = self.shared.capacity;
        todo!("try_submit")
    }

    /// The number of jobs that wait.
    pub fn queued(&self) -> usize {
        self.shared.state.lock().unwrap().queue.len()
    }

    /// Discards the waiting jobs, lets the running jobs finish, and joins all workers.
    pub fn shutdown_now(&self) {
        self.shared.state.lock().unwrap().stop = true;
        self.shared.not_empty.notify_all();
    }
}

impl Drop for Pool {
    fn drop(&mut self) {
        let mut st = self.shared.state.lock().unwrap();
        st.stop = true;
        st.queue.clear();
        drop(st);
        self.shared.not_empty.notify_all();
        for h in self.workers.lock().unwrap().drain(..) {
            let _ = h.join();
        }
    }
}
