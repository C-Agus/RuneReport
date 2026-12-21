//grab the save report button on the report page
const saveReportButton = document.getElementById("save-report-button");

//save the backtest result to local storage when the save report button is clicked
saveReportButton.addEventListener("click", function(event){
    //prevents link from jumping to the top of the page
    event.preventDefault();
    //nothing to save until the backtest has finished (currentResult is set in index.js)
    if (!currentResult)
    {
        saveReportButton.textContent = "Nothing to save yet";
        return;
    }
    //loads the saved reports, or an empty list if none are saved
    const savedReports = JSON.parse(localStorage.getItem("savedReports")) || [];
    //saves the result itself rather than the page's HTML, so the report (and its chart)
    //is rebuilt by report_out/render.js when it's opened again
    //uses unshift to add the report to the front of the list so newest is first
    savedReports.unshift({id: Date.now(), itemId: pageParams.get("id"), itemName: itemName.textContent, icon: itemIcon.src, saveDate: new Date().toLocaleDateString(), result: currentResult});
    //saves the updated list back to local storage
    try
    {
        localStorage.setItem("savedReports", JSON.stringify(savedReports));
        saveReportButton.textContent = "Saved!";
    }
    //local storage is full or turned off
    catch (error)
    {
        console.error(error);
        saveReportButton.textContent = "Couldn't save";
    }
});

//gets the saved report id if the page was opened from the saved reports page (?report=...)
const reportId = pageParams.get("report");
if (reportId)
{
    //finds the saved report with a matching id
    const savedReports = JSON.parse(localStorage.getItem("savedReports")) || [];
    const report = savedReports.find(report => report.id === Number(reportId));
    //hides the save button so a saved report can't be saved twice
    saveReportButton.hidden = true;
    //shows a message if the report no longer exists (deleted, or saved in another browser)
    if (!report)
    {
        itemName.textContent = "Report not found";
        document.title = "Report not found";
        ReportOut.renderMessage(itemReport, "This saved report no longer exists",
            ["It may have been deleted from Saved Reports."],
            { href: "../saved_reports/index.html", text: "Back to Saved Reports" });
    }
    else
    {
        itemName.textContent = report.itemName;
        document.title = report.itemName + " Report";
        itemIcon.src = report.icon;
        itemIcon.hidden = false;
        //rebuilds the report from the saved result
        if (report.result)
        {
            ReportOut.renderReport(report.result, itemReport);
        }
        //reports saved before results were stored kept a snapshot of the HTML instead
        else
        {
            itemReport.innerHTML = report.html;
        }
    }
}
