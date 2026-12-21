//grab the list and the page buttons on the saved reports page
const reportList = document.getElementById("report-list-id");
const pageNumbers = document.getElementById("page-numbers");

//how many reports show on each page
const REPORTS_PER_PAGE = 10;
//how many page numbers show on each side of the current page (same as the browse page)
const PAGE_WINDOW = 2;

//reads the saved reports, or an empty list if none are saved yet (already newest first)
function loadSavedReports()
{
    try
    {
        return JSON.parse(localStorage.getItem("savedReports")) || [];
    }
    catch (error)
    {
        console.error(error);
        return [];
    }
}

//the saved reports shown on this page; replaced after a delete
let savedReports = loadSavedReports();

//the page being shown, starting at 1
let currentPage = 1;

function getPageCount()
{
    return Math.ceil(savedReports.length / REPORTS_PER_PAGE);
}

//builds one row: item name links to the report; the save date and a Delete button show on the right
function createReportRow(report)
{
    //box for the whole row
    const div = document.createElement("div");
    div.className = "report-box";

    //item name that opens the saved report
    const link = document.createElement("a");
    link.href = "../item_report/index.html?report=" + report.id;
    link.textContent = report.itemName;

    //right hand side: save date and Delete button, or the delete confirmation
    const actions = document.createElement("div");
    actions.className = "report-box-actions";

    div.appendChild(link);
    div.appendChild(actions);
    showRowActions(div, report);
    return div;
}

function createRowButton(text, ariaLabel, onClick)
{
    const button = document.createElement("button");
    button.type = "button";
    button.className = "report-button report-row-button";
    button.textContent = text;
    button.setAttribute("aria-label", ariaLabel);
    button.addEventListener("click", onClick);
    return button;
}

//the row's normal right hand side: save date and Delete button
function showRowActions(row, report)
{
    const actions = row.querySelector(".report-box-actions");

    const date = document.createElement("span");
    date.className = "report-box-date";
    date.textContent = report.saveDate;

    const deleteButton = createRowButton("Delete", "Delete saved report: " + report.itemName, function()
    {
        showDeleteConfirm(row, report);
    });
    deleteButton.classList.add("report-delete-button");

    actions.replaceChildren(date, deleteButton);
    return deleteButton;
}

//the row that is asking "Delete this report?", so only one row asks at a time
let confirmingRow = null;
let confirmingReport = null;

//swaps the row's date and Delete button for "Delete this report?" with Delete / Cancel
function showDeleteConfirm(row, report)
{
    closeDeleteConfirm();
    confirmingRow = row;
    confirmingReport = report;

    const question = document.createElement("span");
    question.className = "report-box-confirm";
    question.textContent = "Delete this report?";

    const confirmButton = createRowButton("Delete", "Confirm delete saved report: " + report.itemName, function()
    {
        deleteReport(report.id);
    });
    confirmButton.classList.add("report-confirm-delete-button");

    const cancelButton = createRowButton("Cancel", "Keep saved report: " + report.itemName, function()
    {
        closeDeleteConfirm().focus();
    });
    cancelButton.classList.add("report-cancel-delete-button");

    row.classList.add("confirming-delete");
    row.querySelector(".report-box-actions").replaceChildren(question, confirmButton, cancelButton);
    //Cancel is the safe choice if Enter is pressed again by accident
    cancelButton.focus();
}

//puts the asking row (if any) back to normal and returns its Delete button
function closeDeleteConfirm()
{
    if (!confirmingRow)
    {
        return null;
    }

    const row = confirmingRow;
    const report = confirmingReport;
    confirmingRow = null;
    confirmingReport = null;
    row.classList.remove("confirming-delete");
    return showRowActions(row, report);
}

//removes a report from localStorage and the list, without reloading the page
function deleteReport(id)
{
    //read storage again so reports saved in another tab since this page loaded are kept
    const remaining = loadSavedReports().filter(report => report.id !== id);
    const rowIndex = savedReports.findIndex(report => report.id === id) - (currentPage - 1) * REPORTS_PER_PAGE;

    try
    {
        localStorage.setItem("savedReports", JSON.stringify(remaining));
    }
    //local storage is turned off
    catch (error)
    {
        console.error(error);
        const question = confirmingRow && confirmingRow.querySelector(".report-box-confirm");
        if (question)
        {
            question.textContent = "Couldn't delete";
        }
        return;
    }

    confirmingRow = null;
    confirmingReport = null;
    savedReports = remaining;

    //deleting the last report on a page goes back a page
    currentPage = Math.max(1, Math.min(currentPage, getPageCount()));
    renderReports();

    //keep keyboard focus nearby: the Delete button now in the same spot, or the list itself
    const deleteButtons = reportList.querySelectorAll(".report-delete-button");
    if (deleteButtons.length > 0)
    {
        deleteButtons[Math.min(Math.max(rowIndex, 0), deleteButtons.length - 1)].focus();
    }
    else
    {
        reportList.focus();
    }
}

//shows the reports on the current page, then redraws the page buttons
function renderReports()
{
    //any open "Delete this report?" belongs to a row that is about to be replaced
    confirmingRow = null;
    confirmingReport = null;

    //displays a message if no saved reports exist yet
    if (savedReports.length === 0)
    {
        reportList.textContent = "No saved reports yet";
        pageNumbers.replaceChildren();
        return;
    }

    const start = (currentPage - 1) * REPORTS_PER_PAGE;
    const rows = savedReports.slice(start, start + REPORTS_PER_PAGE).map(createReportRow);
    reportList.replaceChildren(...rows);

    renderPageNumbers();
}

function goToPage(page)
{
    if (page < 1 || page > getPageCount() || page === currentPage)
    {
        return;
    }

    currentPage = page;
    renderReports();
    window.scrollTo(0, 0);
}

function createPageButton(label, page, ariaLabel)
{
    const button = document.createElement("button");
    button.type = "button";
    button.className = "page-button";
    button.textContent = label;

    if (ariaLabel)
    {
        button.setAttribute("aria-label", ariaLabel);
    }

    if (page === currentPage && label === String(page))
    {
        button.classList.add("current-page");
        button.setAttribute("aria-current", "page");
    }

    if (page < 1 || page > getPageCount())
    {
        button.disabled = true;
    }

    button.addEventListener("click", function()
    {
        goToPage(page);
    });

    return button;
}

function createPageGap()
{
    const gap = document.createElement("span");
    gap.className = "page-gap";
    gap.textContent = "...";
    return gap;
}

//< 1 ... 4 5 [6] 7 8 ... 20 >
function renderPageNumbers()
{
    const pageCount = getPageCount();

    //no buttons needed when everything fits on one page
    if (pageCount <= 1)
    {
        pageNumbers.replaceChildren();
        return;
    }

    const buttons = [createPageButton("<", currentPage - 1, "Previous page")];

    const first = Math.max(1, currentPage - PAGE_WINDOW);
    const last = Math.min(pageCount, currentPage + PAGE_WINDOW);

    if (first > 1)
    {
        buttons.push(createPageButton("1", 1));
        if (first > 2)
        {
            buttons.push(createPageGap());
        }
    }

    for (let page = first; page <= last; page++)
    {
        buttons.push(createPageButton(String(page), page));
    }

    if (last < pageCount)
    {
        if (last < pageCount - 1)
        {
            buttons.push(createPageGap());
        }
        buttons.push(createPageButton(String(pageCount), pageCount));
    }

    buttons.push(createPageButton(">", currentPage + 1, "Next page"));

    pageNumbers.replaceChildren(...buttons);
}

renderReports();
