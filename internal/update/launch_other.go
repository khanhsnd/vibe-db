//go:build !windows

package update

import "errors"

func launchElevated(string, string) error {
	return errors.New("automatic installation is available on Windows only")
}
