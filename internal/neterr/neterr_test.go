package neterr

import (
	"database/sql/driver"
	"errors"
	"fmt"
	"io"
	"net"
	"os"
	"syscall"
	"testing"

	"github.com/khanhsnd/vibe-db/internal/domain"
)

func TestMapCallsACutConnectionLost(t *testing.T) {
	reset := &net.OpError{Op: "read", Net: "tcp", Err: os.NewSyscallError("read", syscall.ECONNRESET)}

	for name, err := range map[string]error{
		"bad conn":       driver.ErrBadConn,
		"eof":            fmt.Errorf("failed to receive message: %w", io.ErrUnexpectedEOF),
		"plain eof":      io.EOF,
		"closed socket":  net.ErrClosed,
		"reset by peer":  reset,
		"broken pipe":    &net.OpError{Op: "write", Net: "tcp", Err: syscall.EPIPE},
		"aborted by app": syscall.ECONNABORTED,
	} {
		if got := Map(err); !errors.Is(got, domain.ErrConnectionLost) {
			t.Errorf("%s: Map(%v) = %v, want ErrConnectionLost", name, err, got)
		}
	}
}

func TestMapKeepsAHostThatWasNeverReachedUnreachable(t *testing.T) {
	refused := &net.OpError{Op: "dial", Net: "tcp", Err: os.NewSyscallError("connect", syscall.ECONNREFUSED)}
	if got := Map(refused); !errors.Is(got, domain.ErrHostUnreachable) {
		t.Errorf("Map(refused) = %v, want ErrHostUnreachable", got)
	}
}
