package app

import "github.com/khanhsnd/vibe-db/internal/longvalue"

// shelfFor is where one read's long values go, and nil where they are to cross whole: the caller did
// not ask, or named no run and so could never say when to let go of them.
func shelfFor(shorten bool, runID string) *longvalue.Shelf {
	if !shorten || runID == "" {
		return nil
	}
	return longvalue.NewShelf(runID)
}

// LoadWholeValues answers with the values these shortened ones stand for, in the same order. A value
// that was never shortened comes back as it is.
func (a *ConnectionAPI) LoadWholeValues(values []string) ([]string, error) {
	whole := make([]string, len(values))
	for at, value := range values {
		text, err := a.values.Whole(value)
		if err != nil {
			return nil, wrapError(err)
		}
		whole[at] = text
	}
	return whole, nil
}

// ReleaseValues lets go of the long values of a read whose rows have left the screen. An unknown id
// is ignored: most reads hold none.
func (a *ConnectionAPI) ReleaseValues(runID string) {
	a.values.Release(runID)
}

// wholeValue puts back what a shortened value stands for, on its way to a server or a file.
func (a *ConnectionAPI) wholeValue(value **string) error {
	if *value == nil {
		return nil
	}
	whole, err := a.values.Whole(**value)
	if err != nil {
		return err
	}
	*value = &whole
	return nil
}

func (a *ConnectionAPI) wholeKey(key map[string]string) error {
	for column, value := range key {
		whole, err := a.values.Whole(value)
		if err != nil {
			return err
		}
		key[column] = whole
	}
	return nil
}

func (a *ConnectionAPI) wholeRows(rows [][]*string) error {
	for _, row := range rows {
		for at := range row {
			if err := a.wholeValue(&row[at]); err != nil {
				return err
			}
		}
	}
	return nil
}
