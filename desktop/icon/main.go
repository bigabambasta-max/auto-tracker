package main

import (
	"github.com/tc-hib/winres"
	"image/png"
	"os"
)

func check(e error) {
	if e != nil {
		panic(e)
	}
}
func main() {
	f, e := os.Open("../public/icon-512.png")
	check(e)
	defer f.Close()
	img, e := png.Decode(f)
	check(e)
	icon, e := winres.NewIconFromResizedImage(img, []int{256, 128, 64, 48, 32, 16})
	check(e)
	var rs winres.ResourceSet
	check(rs.SetIcon(winres.ID(1), icon))
	out, e := os.Create("icon_windows_amd64.syso")
	check(e)
	defer out.Close()
	check(rs.WriteObject(out, winres.ArchAMD64))
}
