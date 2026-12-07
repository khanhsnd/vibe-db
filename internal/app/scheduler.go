package app

import (
	"context"
	"sync"
	"time"

	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/schedule"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

// tickEvery is how often the clock is looked at. It is half a minute because the finest cadence a
// task has is a minute, and a job that fires "every 5 minutes" landing up to half a minute late is a
// job nobody is watching to the second — while a tick per second would be a file read per second for
// the entire life of the window.
const tickEvery = 30 * time.Second

// scheduler is the clock. It owns two things and no more: which tasks are firing right now, and the
// loop that asks the store what is due.
//
// **It runs only while the app is open.** This is a desktop client and not a service: nothing is
// installed on the machine, no daemon is left behind, and a laptop that was shut at two in the
// morning ran nothing at two in the morning — which is what `CatchUp` is the reader's answer to.
type scheduler struct {
	api *ConnectionAPI

	mu       sync.Mutex
	inFlight map[string]bool
	// ranAt is when each task last *started* in this process, whether or not the store managed to
	// write it down. It is what keeps a job from being fired twice for one moment — see tick — and
	// from being fired every half minute by a schedules.json that cannot be written.
	ranAt map[string]time.Time
	stop  chan struct{}
}

func newScheduler(api *ConnectionAPI) *scheduler {
	return &scheduler{api: api, inFlight: make(map[string]bool), ranAt: make(map[string]time.Time)}
}

// start arms the tasks that slept through their moment and then watches the clock. It is called once
// the window is up, because a job that fires needs somewhere to report to.
func (s *scheduler) start(ctx context.Context) {
	s.mu.Lock()
	if s.stop != nil {
		s.mu.Unlock()
		return
	}
	stop := make(chan struct{})
	s.stop = stop
	s.mu.Unlock()

	// Arming is the one write here that happens before any tick: a task that does not catch up is
	// moved past the firing it missed, so opening the app at nine in the morning does not set last
	// night's backup going. See schedule.Store.Arm.
	_ = s.api.tasks.Arm(time.Now())

	go func() {
		ticker := time.NewTicker(tickEvery)
		defer ticker.Stop()

		for {
			select {
			case <-stop:
				return
			case <-ctx.Done():
				return
			case <-ticker.C:
				s.tick()
			}
		}
	}()
}

func (s *scheduler) close() {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.stop != nil {
		close(s.stop)
		s.stop = nil
	}
}

// shutdownGrace is how long closing the app waits for a running job to notice it has been told to
// stop. A job holds no transaction a dying process would leave behind, but a backup does hold a file
// it removes when it fails — and a run it never got to record would read as one still going.
const shutdownGrace = 10 * time.Second

// drain waits until no job is running, or until the time is up. It is called after the context every
// job runs under has been cancelled, so what it waits for is the clean-up, not the work.
func (s *scheduler) drain(grace time.Duration) {
	deadline := time.Now().Add(grace)
	for time.Now().Before(deadline) {
		s.mu.Lock()
		idle := len(s.inFlight) == 0
		s.mu.Unlock()
		if idle {
			return
		}
		time.Sleep(20 * time.Millisecond)
	}
}

// tick fires everything whose moment has come, each on its own goroutine.
//
// Its own and not one after another, because a job is given hours: a backup that runs from two in
// the morning until four would otherwise be two hours in which nothing else on this clock could
// fire, and the ticker itself would be the thing waiting. What is *not* allowed to overlap is one
// task with itself — see fire, which is also what keeps a long job from being started again by every
// tick while it is still going.
//
// A task is claimed **here**, before its goroutine starts, and then asked once more whether it is
// still due: the list was read before the claim, and a run of the same task that ended in between
// has moved its moment on. Without that second look, a long job finishing just as the tick read the
// file would be started again at once.
func (s *scheduler) tick() {
	now := time.Now()
	due, err := s.api.tasks.Due(now)
	if err != nil {
		return
	}

	for _, task := range due {
		if !s.claim(task.ID) {
			continue
		}
		if !s.stillDue(task, now) {
			s.release(task.ID)
			continue
		}
		go func() { _ = s.run(task) }()
	}
}

// stillDue is the task's moment counted from the last time it started in this process as well as
// from the last run the file holds — whichever is later.
func (s *scheduler) stillDue(task schedule.Task, now time.Time) bool {
	s.mu.Lock()
	started := s.ranAt[task.ID]
	s.mu.Unlock()

	if started.After(task.LastRun) {
		task.LastRun = started
	}
	return task.Due(now)
}

// fire runs one task, writes down what it came to, and tells the window twice — once as it starts and
// once as it ends, so a list left open shows a job going rather than a row that changes when nobody
// was looking.
//
// A failure inside the job is **not** an error here: it is an outcome, and it is kept. What is an
// error is a task that is already going, which is the one thing pressing Run cannot be allowed to do
// twice — the two runs would write the same file.
func (s *scheduler) fire(task schedule.Task) (schedule.Run, error) {
	if !s.claim(task.ID) {
		return schedule.Run{}, domain.ErrTaskRunning
	}
	return s.run(task), nil
}

// run is a claimed task's firing, and gives the claim back when it is over.
func (s *scheduler) run(task schedule.Task) schedule.Run {
	defer s.release(task.ID)

	s.emit(TaskEvent{TaskID: task.ID, Running: true})

	started := time.Now()
	s.mu.Lock()
	s.ranAt[task.ID] = started
	s.mu.Unlock()

	outcome, summary, detail := s.api.doTask(task)

	run := schedule.Run{
		At:        started,
		ElapsedMs: time.Since(started).Milliseconds(),
		Outcome:   outcome,
		Summary:   summary,
		Detail:    detail,
	}

	// The clock moves on the moment the run is written down, and it counts from when the run
	// *started*: a nightly backup that took an hour is still last night's two o'clock backup.
	// A run that cannot be written down still happened, and ranAt says so to the next tick — so a
	// file that will not save is a history that stops, and never a job fired every half minute.
	_ = s.api.tasks.Record(task.ID, run)

	s.emit(TaskEvent{TaskID: task.ID, Running: false, Run: taskRunDTO(task.ID, run)})
	return run
}

func (s *scheduler) running(id string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()

	return s.inFlight[id]
}

// claim marks a task as going, and answers false where it already was.
func (s *scheduler) claim(id string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.inFlight[id] {
		return false
	}
	s.inFlight[id] = true
	return true
}

func (s *scheduler) release(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()

	delete(s.inFlight, id)
}

func (s *scheduler) emit(event TaskEvent) {
	wailsruntime.EventsEmit(s.api.ctx, EventTaskRun, event)
}
