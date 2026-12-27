// The UMD bundle exposes a namespace object, so destructure the class from it.
requirejs(["../dist/eventhub.umd"], function({ Eventhub }) {
  console.log("Eventhub loaded");
  let eventhub = new Eventhub("ws://127.0.0.1:8080", "myJWTToken");

  eventhub.connect().then(res=>{
    eventhub.subscribe("test/#", function (data) {
      document.write("Callback called:<br>Message: ", data.message, "<br>Topic: ", data.topic, "<br>ID: ", data.id, "<br><br>");
    }).then(res => {
      document.write("Successfully subscribed to ", res.topic, "!<br><br>")
    }).catch(res=>{
      console.log("Failed to subscribe to channel.<br>");
    });

    // A request is rejected if the server answers with an error, or if the
    // connection is lost before the answer arrives, so always handle the failure.
    eventhub.publish("test/myTopic1", "This is a test message!").catch(err=>{
      console.log("Failed to publish:", err);
    });
    eventhub.publish("test/myTopic2", "This is another test message :)").catch(err=>{
      console.log("Failed to publish:", err);
    });

    eventhub.listSubscriptions().then(foo=>{
      document.write("<br>List of currenly subscribed topics:<ul>");

      foo.forEach(topicName => {
        document.write("<li>" + topicName + "</li>");
      });

      document.write("</ul>");
    }).catch(err=>{
      console.log("Failed to list subscriptions:", err);
    });
  }).catch(res=>{
    console.log("Failed to connect:", res);
  });
});
