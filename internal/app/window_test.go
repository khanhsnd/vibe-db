package app

import "testing"

func TestTranslucentIsReadFromTheSettings(t *testing.T) {
	for raw, want := range map[string]bool{
		``:                                    false,
		`not json`:                            false,
		`{"theme":"dark"}`:                    false,
		`{"theme":"dark","translucent":true}`: true,
		`{"translucent":false}`:               false,
	} {
		if got := translucentIn(raw); got != want {
			t.Errorf("translucentIn(%q) = %v, want %v", raw, got, want)
		}
	}
}
