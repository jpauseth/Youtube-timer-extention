const video = document.querySelector("video.html5-main-video");

if (video) {
    video.volume = 0.5;
    video.pause();

    console.log("Video found and modified");
} else {
    console.log("No video found");
}